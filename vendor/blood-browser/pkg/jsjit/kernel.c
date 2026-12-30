// A small, closed instruction set for integer loops. The only ABI exposed
// to generated code is a private fixed-size packet, never the JS heap.
// No calls, indirect branches, address literals or variable displacements.
// Only the counter latch goes backwards. A flow filter can skip ahead
// to the latch; all other branches target the same side exit.
#include <stddef.h>
#include <stdint.h>

#if defined(__linux__) && defined(__x86_64__) && !defined(__ILP32__) && !defined(BB_NO_JIT)
#include <sys/mman.h>
#include <string.h>
#include <unistd.h>

enum { PAGE = 4096, MAX_OPS = 20, MAX_FLOW = 56, FIRST = 11, LANES = 4096, HEADER = 32, EXITS_CAP = 2 * MAX_FLOW + 16 };
typedef struct {
    uint8_t bytes[PAGE];
    size_t len;
    size_t exits[EXITS_CAP];
    size_t count;
    int overflow;
    // In NESTED mode, slots FIRST..FIRST+reg_pool-1 live in callee-saved GPRs
    // {ebp, ebx, r12d, r13d, r14d, r15d} for zero-spill execution.
    int reg_pool;
    int kept_in_ecx;
    uint8_t ecx_lane;
    uint8_t lane_reg[11];
    int elem_in_eax;
} Assembler;

static const uint8_t g_pool_reg[6] = { 5, 3, 12, 13, 14, 15 };

static void byte(Assembler *a, uint8_t v) {
    if (a->len < PAGE) a->bytes[a->len++] = v;
    else a->overflow = 1;
}

static void word(Assembler *a, uint32_t v) {
    for (unsigned i = 0; i < 32; i += 8) byte(a, v >> i);
}

static void exit_if(Assembler *a, uint8_t condition) {
    byte(a, 0x0f); byte(a, condition);
    if (a->count < EXITS_CAP && a->len + 4 <= PAGE) a->exits[a->count++] = a->len;
    else a->overflow = 1;
    word(a, 0);
}

static int patch_rel32(Assembler *a, size_t pos, size_t target) {
    if (a->overflow || pos + 4 > a->len || target > PAGE) { a->overflow = 1; return 0; }
    uint32_t rel = (uint32_t)(target - pos - 4);
    memcpy(a->bytes + pos, &rel, sizeof rel);
    return 1;
}

static void emit_mov32(Assembler *a, uint8_t dst, uint8_t src) {
    uint8_t rex = (uint8_t)(0x40 | ((src >> 3) << 2) | (dst >> 3));
    if (rex != 0x40) byte(a, rex);
    byte(a, 0x89);
    byte(a, (uint8_t)(0xc0 | ((src & 7) << 3) | (dst & 7)));
}

static int reg_gpr(const Assembler *a, uint8_t src) {
    if (src >= 128) return -1;
    if (src == 0) return 8;   // r8d
    if (src == 1) return 1;   // ecx
    if (src == 2) return 10;  // r10d
    if (a->ecx_lane && src == a->ecx_lane) return 1;
    if (src >= 3 && src <= 10 && a->lane_reg[src]) return (int)a->lane_reg[src];
    if (a->reg_pool > 0 && src >= FIRST && src < (uint8_t)(FIRST + a->reg_pool)) {
        return (int)g_pool_reg[src - FIRST];
    }
    return -1;
}

// A source is the accumulator, induction variable, current array element,
// a parameter, an earlier result, or a small literal. Load into eax or r9d.
static void load(Assembler *a, uint8_t src, int right) {
    if (src >= 128) {
        if (right) byte(a, 0x41);
        byte(a, right ? 0xb9 : 0xb8);
        word(a, src - 128);
    } else if (src < 3) {
        // r8d, ecx, r10d respectively.
        if (right || src != 1) byte(a, 0x40 | (right ? 4 : 0) | (src == 1 ? 0 : 1));
        byte(a, 0x8b); byte(a, 0xc0 | (right ? 8 : 0) | src);
    } else if (a->ecx_lane && src == a->ecx_lane) {
        emit_mov32(a, right ? 9 : 0, 1);
    } else if (src >= 3 && src <= 10 && a->lane_reg[src]) {
        emit_mov32(a, right ? 9 : 0, a->lane_reg[src]);
    } else if (a->reg_pool > 0 && src >= FIRST && src < (uint8_t)(FIRST + a->reg_pool)) {
        emit_mov32(a, right ? 9 : 0, g_pool_reg[src - FIRST]);
    } else {
        if (right) byte(a, 0x44);
        byte(a, 0x8b); byte(a, right ? 0x8f : 0x87);
        word(a, src * 8u);
    }
}

// Truncating arithmetic is safe only when a value has a single
// consumer chain ending in ToInt32. In particular int32 * int32 in
// general is NOT exact in binary64, even immediately before a bit op.
static int truncates(const uint32_t *ops, size_t count, size_t i) {
    if ((ops[i] & 255) == 2 && !(ops[i] & 0x808000u)) return 0;
    for (unsigned depth = 0; depth < 2; ++depth) {
        unsigned reg = FIRST + i;
        // Independent instructions may separate the definition from
        // its only consumer. SSA temporaries have no other observers.
        size_t use = count;
        for (size_t j = i + 1; j < count; ++j) {
            if (((ops[j] >> 8) & 255) != reg && (ops[j] >> 16) != reg) continue;
            if (use != count) return 0;
            use = j;
        }
        if (use == count) return 0;
        i = use;
        unsigned next = ops[i] & 255;
        if (next == 6 || next == 7 || (next >= 9 && next <= 11)) return 1;
        // Allow one further add/subtract. Even two copies of a
        // small-literal product fit within 40 significant bits.
        if (next > 1) return 0;
    }
    return 0;
}

// JS Number, not C integer arithmetic. Overflow and a possibly signed
// zero product exit *before* any result can be committed by the caller.
static int binary(Assembler *a, unsigned op, uint8_t rhs, int no_ovf, int discard_neg_zero, int positive_factor) {
    if (op == 6 || op == 7) {
        if (rhs < 128) return 0;
        byte(a, 0xc1); byte(a, op == 6 ? 0xe0 : 0xf8); byte(a, rhs & 31);
        return 1;
    }
    if (rhs >= 128) {
        uint8_t imm = (uint8_t)(rhs - 128u); // 0..127 fits in signed imm8!
        if (op == 10 && imm == 0) return 1; // x | 0 is a no-op on already-int32 eax!
        if (op == 0 || op == 1 || op == 9 || op == 10 || op == 11) {
            static const uint8_t ext[12] = {0xc0, 0xe8, 0, 0, 0, 0, 0, 0, 0, 0xe0, 0xc8, 0xf0};
            byte(a, 0x83); byte(a, ext[op]); byte(a, imm);
            if (!no_ovf && op <= 1) exit_if(a, 0x80);
            return 1;
        }
        if (op == 2 || op == 3) {
            if (no_ovf && op == 2 && (imm == 3 || imm == 5 || imm == 9)) {
                // 1-cycle lea eax, [rax + rax*{2,4,8}] instead of 3-cycle imul (positive imm cannot make -0).
                uint8_t sib = imm == 3 ? 0x40 : (imm == 5 ? 0x80 : 0xc0);
                byte(a, 0x8d); byte(a, 0x04); byte(a, sib);
                return 1;
            }
            if (no_ovf && op == 2 && imm == 17) {
                // 2-cycle (eax << 4) + eax instead of 3-cycle imul (positive imm cannot make -0).
                byte(a, 0x41); byte(a, 0x89); byte(a, 0xc1); // mov r9d, eax
                byte(a, 0xc1); byte(a, 0xe0); byte(a, 4);    // shl eax, 4
                byte(a, 0x41); byte(a, 0x03); byte(a, 0xc1); // add eax, r9d
                return 1;
            }
            byte(a, 0x6b); byte(a, 0xc0); byte(a, imm); // imul eax, eax, imm8
            if (!no_ovf) exit_if(a, 0x80);
            if (op == 2 && !discard_neg_zero && !positive_factor) {
                byte(a, 0x85); byte(a, 0xc0); exit_if(a, 0x84);
            }
            return 1;
        }
        if (op >= 12 && op <= 19) {
            static const uint8_t cond[8] = {0x94,0x95,0x94,0x95,0x9c,0x9e,0x9f,0x9d};
            byte(a, 0x83); byte(a, 0xf8); byte(a, imm); // cmp eax, imm8
            byte(a, 0x0f); byte(a, cond[op-12]); byte(a, 0xc0);
            byte(a, 0x0f); byte(a, 0xb6); byte(a, 0xc0);
            return 1;
        }
    }
    int rg = reg_gpr(a, rhs);
    if (rg < 0) { load(a, rhs, 1); rg = 9; }
    uint8_t rm = (uint8_t)(0xc0 | (rg & 7));
    if (op >= 12 && op <= 19) {
        static const uint8_t cond[8] = {0x94,0x95,0x94,0x95,0x9c,0x9e,0x9f,0x9d};
        if (rg >= 8) byte(a, 0x41);
        byte(a, 0x3b); byte(a, rm); // cmp eax, reg
        byte(a, 0x0f); byte(a, cond[op-12]); byte(a, 0xc0);
        byte(a, 0x0f); byte(a, 0xb6); byte(a, 0xc0); // movzx eax, al
        return 1;
    }
    if (rg >= 8) byte(a, 0x41);
    switch (op) {
    case 0: byte(a, 0x03); break; // add eax, reg
    case 1: byte(a, 0x2b); break; // sub
    case 2: case 3: byte(a, 0x0f); byte(a, 0xaf); break; // imul
    case 9: byte(a, 0x23); break; // and
    case 10: byte(a, 0x0b); break; // or
    case 11: byte(a, 0x33); break; // xor
    default: return 0;
    }
    byte(a, rm);
    if (!no_ovf && op <= 3) exit_if(a, 0x80); // jo
    // Unless JS discards -0 (bitwise consumer) or operand signs prove +0,
    // exit on a zero product so the interpreter can materialize -0.
    if (op == 2 && !discard_neg_zero && !positive_factor) {
        byte(a, 0x85); byte(a, 0xc0); exit_if(a, 0x84); // test eax,eax; jz
    }
    return 1;
}

static int binary_imm32(Assembler *a, unsigned op, uint32_t imm, int no_ovf, int discard_neg_zero, int x_nonneg) {
    if (op == 0 || op == 1 || op == 9 || op == 10 || op == 11) {
        static const uint8_t opc[12] = {0x05, 0x2d, 0, 0, 0, 0, 0, 0, 0, 0x25, 0x0d, 0x35};
        byte(a, opc[op]); word(a, imm);
        if (!no_ovf && op <= 1) exit_if(a, 0x80);
        return 1;
    }
    if (op == 2 || op == 3) {
        byte(a, 0x69); byte(a, 0xc0); word(a, imm); // imul eax, eax, imm32
        if (!no_ovf) exit_if(a, 0x80);
        if (op == 2 && !discard_neg_zero && imm == 0 && !x_nonneg) {
            byte(a, 0x85); byte(a, 0xc0); exit_if(a, 0x84);
        }
        return 1;
    }
    if (op >= 12 && op <= 19) {
        static const uint8_t cond[8] = {0x94,0x95,0x94,0x95,0x9c,0x9e,0x9f,0x9d};
        byte(a, 0x3d); word(a, imm); // cmp eax, imm32
        byte(a, 0x0f); byte(a, cond[op-12]); byte(a, 0xc0);
        byte(a, 0x0f); byte(a, 0xb6); byte(a, 0xc0);
        return 1;
    }
    return 0;
}

static void emit_cmp_imm32(Assembler *a, int r_cx, uint32_t imm) {
    if (r_cx == 0) {
        byte(a, 0x3d); word(a, imm);
    } else {
        if (r_cx >= 8) byte(a, 0x41);
        byte(a, 0x81); byte(a, (uint8_t)(0xf8 | (r_cx & 7))); word(a, imm);
    }
}

static void emit_lea_add_imm8(Assembler *a, int r_x, uint8_t imm) {
    if (r_x >= 8) byte(a, 0x41);
    byte(a, 0x8d);
    if ((r_x & 7) == 4) { // rsp or r12 needs SIB 0x24
        byte(a, 0x44); byte(a, 0x24); byte(a, imm);
    } else {
        byte(a, (uint8_t)(0x40 | (r_x & 7))); byte(a, imm);
    }
}

int32_t bb_kernel_supported(void) { return sysconf(_SC_PAGESIZE) == PAGE; }

// Fail closed before reserving a worker. Probe only the same private
// W -> RX transition used below. There is no code and nothing is run.
int32_t bb_kernel_permitted(void) {
    if (!bb_kernel_supported()) return 0;
    void *p = mmap(NULL, PAGE, PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (p == MAP_FAILED) return 0;
    int ok = p && mprotect(p, PAGE, PROT_READ | PROT_EXEC) == 0;
    munmap(p, PAGE);
    return ok;
}

// A flow is a longer SSA expression with one optional filter, never
// arbitrary jump offsets. 4 folds into r8d, 5 writes to the private
// input copy. Both use the same lane and packet ABI as ordinary loops.
enum { FOLD = 4, TRANSFORM = 5, NESTED = 6, MAX_NESTED_OPS = 80, SELECT = 20, LITERAL = 21, KEEP = 22,
       SLOTS = FIRST + MAX_FLOW };

typedef struct {
    uint8_t uses[SLOTS], last[SLOTS], slot[SLOTS];
    uint8_t until[HEADER];
    uint8_t fused_cmp[MAX_FLOW];
    uint8_t fused_lit[MAX_FLOW];
    uint8_t keep_eax_cmp[MAX_FLOW];
    uint8_t select_no_eax[MAX_FLOW];
    uint8_t select_cmp_eax[MAX_FLOW];
    uint8_t select_const[MAX_FLOW];
    uint8_t dead_op[MAX_FLOW];
    uint8_t rhs_in_eax[MAX_FLOW];
    uint8_t no_ovf[MAX_FLOW];
    uint8_t fold_r8_tail; // 1 when final 3 ops are (acc*c + prev_eax) | 0
    uint8_t fold_r8_c;
    int64_t lo[SLOTS], hi[SLOTS];
} Flow;

static int flow_wrap(const Flow *f, const uint32_t *ops, size_t i);

static int valid_flow_lim(Flow *f, const uint32_t *ops, size_t count, unsigned max_slot, int allow_fold_tail) {
    unsigned filters = 0;
    for (size_t i = 0; i < count; ++i) {
        uint32_t w = ops[i];
        unsigned op = w & 255;
        if (op == LITERAL) continue;  // 24-bit nonnegative integer
        if (op > KEEP || op == 3 || op == 8 || (op != SELECT && w >> 24)) return 0;
        if (op == KEEP && (++filters > 1 || i + 1 == count || w >> 16)) return 0;
        if ((op == 4 || op == 5) && (w >> 16) <= 128) return 0;
        if ((op == 6 || op == 7) && (w >> 16) < 128) return 0;
        for (unsigned j = 8; j <= (op == SELECT ? 24 : 16); j += 8) {
            uint8_t src = w >> j;
            if (src < FIRST || src >= 128) continue;
            if (src >= FIRST+i || (ops[src-FIRST] & 255) == KEEP) return 0;
            f->uses[src]++;
            f->last[src] = i;
        }
    }
    // Fold LITERAL (24-bit imm) directly into its consumers (zero register/spill slot needed).
    for (size_t i = 0; i + 1 < count; ++i) {
        if ((ops[i] & 255u) != LITERAL) continue;
        f->fused_lit[i] = 1;
        f->uses[FIRST + i] = 0;
    }
    // Fuse single-use comparison ops directly into SELECT (cmp + cmov) or KEEP (cmp + jcc).
    for (size_t i = 0; i < count; ++i) {
        uint32_t w = ops[i];
        unsigned op = w & 255u;
        if (op != SELECT && op != KEEP) continue;
        uint8_t flag = (op == SELECT) ? (uint8_t)(w >> 24) : (uint8_t)(w >> 8);
        if (flag < FIRST || flag >= FIRST + i || f->uses[flag] != 1) continue;
        size_t ci = (size_t)(flag - FIRST);
        uint32_t cw = ops[ci];
        unsigned cop = cw & 255u;
        if (cop < 12u || cop > 19u) continue;
        f->fused_cmp[ci] = 1;
        f->uses[flag] = 0;
        uint8_t cx = (uint8_t)(cw >> 8), cy = (uint8_t)(cw >> 16);
        if (op == KEEP && ci == i - 1 && cx >= FIRST && cx == FIRST + ci - 1 &&
            f->uses[cx] == 1 && !f->fused_cmp[ci - 1] && !f->fused_lit[ci - 1]) {
            // cx is already live in eax right before KEEP!
            f->keep_eax_cmp[i] = 1;
        } else if (cx >= FIRST && cx < 128 && !f->fused_lit[cx - FIRST]) {
            f->uses[cx]++;
            if (f->last[cx] < i) f->last[cx] = (uint8_t)i;
        }
        if (cy >= FIRST && cy < 128 && !f->fused_lit[cy - FIRST]) {
            f->uses[cy]++;
            if (f->last[cy] < i) f->last[cy] = (uint8_t)i;
        }
    }
    // Detect SELECT whose `no` (y) is already live in eax from the immediately preceding
    // emitted op (skipping zero-code fused_cmp / fused_lit ops). Avoids spilling `no` and
    // keeps `no` (and optionally fused cmp lhs `cx`) directly in eax!
    for (size_t i = 0; i < count; ++i) {
        uint32_t w = ops[i];
        if ((w & 255u) != SELECT) continue;
        uint8_t flag = (uint8_t)(w >> 24);
        if (flag < FIRST || flag >= FIRST + i || !f->fused_cmp[flag - FIRST]) continue;
        uint8_t y = (uint8_t)(w >> 16);
        uint8_t x = (uint8_t)(w >> 8);
        if (y < FIRST || y >= FIRST + i || x == y) continue;
        size_t prev = i;
        while (prev > 0 && (f->fused_cmp[prev - 1] || f->fused_lit[prev - 1] || f->dead_op[prev - 1])) --prev;
        if (prev == 0 || (prev - 1) != (size_t)(y - FIRST)) continue;
        if (f->last[y] != i) continue;
        uint32_t cw = ops[flag - FIRST];
        uint8_t cx = (uint8_t)(cw >> 8), cy = (uint8_t)(cw >> 16);
        if (f->uses[y] == 1 && cx != y && cy != y) {
            f->select_no_eax[i] = 1;
        } else if (f->uses[y] == 2 && cx == y && cy != y) {
            f->select_no_eax[i] = 1;
            f->select_cmp_eax[i] = 1;
        }
    }
    // Exact 64-bit interval range analysis [lo, hi] in int32 domain:
    // proves overflow-freedom (`no_ovf`) and non-negativity (`lo >= 0`) soundly for all int32 inputs.
    for (unsigned s = 0; s < FIRST; ++s) { f->lo[s] = -2147483648LL; f->hi[s] = 2147483647LL; }
    for (size_t i = 0; i < count; ++i) {
        uint32_t w = ops[i];
        unsigned op = w & 255u;
        uint8_t x = (uint8_t)(w >> 8), y = (uint8_t)(w >> 16);
        unsigned id = FIRST + (unsigned)i;
        int64_t lx = (x >= 128) ? (int64_t)(x - 128u) : f->lo[x];
        int64_t hx = (x >= 128) ? (int64_t)(x - 128u) : f->hi[x];
        int64_t ly = (y >= 128) ? (int64_t)(y - 128u) : f->lo[y];
        int64_t hy = (y >= 128) ? (int64_t)(y - 128u) : f->hi[y];
        int64_t rlo = -2147483648LL, rhi = 2147483647LL;
        int wrap = (op <= 2) && flow_wrap(f, ops, i);
        if (op == LITERAL) {
            int64_t v = (int64_t)(w >> 8);
            rlo = v; rhi = v;
        } else if (op == 4) {
            int64_t d = (int64_t)(y - 128u);
            rlo = 0; rhi = d - 1;
        } else if (op == 5) {
            int64_t d = (int64_t)(y - 128u);
            int64_t al = lx > 0 ? lx : 0;
            int64_t ah = hx > 0 ? hx : 0;
            rlo = al / d; rhi = ah / d;
        } else if (op == 9) {
            if (lx >= 0 && ly >= 0) { rlo = 0; rhi = hx < hy ? hx : hy; }
            else if (lx >= 0) { rlo = 0; rhi = hx; }
            else if (ly >= 0) { rlo = 0; rhi = hy; }
            else {
                int64_t mx = (-lx > hx ? -lx : hx), my = (-ly > hy ? -ly : hy);
                int64_t m = mx > my ? mx : my;
                if (m < (1LL << 29)) { int64_t b = 1; while (b <= m) b <<= 1; rlo = -b; rhi = b - 1; }
            }
        } else if (op == 7) {
            unsigned sh = (unsigned)(y - 128u) & 31u;
            rlo = lx >> sh; rhi = hx >> sh;
        } else if (op == 6) {
            unsigned sh = (unsigned)(y - 128u) & 31u;
            if (sh < 31) {
                int64_t a = lx * (1LL << sh), b = hx * (1LL << sh);
                if (a >= -2147483648LL && b <= 2147483647LL) { rlo = a; rhi = b; }
            }
        } else if (op == 0) {
            int64_t sl = lx + ly, sh = hx + hy;
            if (sl >= -2147483648LL && sh <= 2147483647LL) { f->no_ovf[i] = 1; rlo = sl; rhi = sh; }
            else if (!wrap) { rlo = sl < -2147483648LL ? -2147483648LL : sl; rhi = sh > 2147483647LL ? 2147483647LL : sh; }
        } else if (op == 1) {
            int is_rebate = (y >= FIRST && y < FIRST + i && (ops[y - FIRST] & 255u) == 7u &&
                ((ops[y - FIRST] >> 8) & 255u) == x && ((ops[y - FIRST] >> 16) & 255u) > 128u);
            if (is_rebate) {
                unsigned sh = (unsigned)((ops[y - FIRST] >> 16) - 128u) & 31u;
                f->no_ovf[i] = 1;
                rlo = lx - (lx >> sh);
                rhi = hx - (hx >> sh);
            } else {
                int64_t dl = lx - hy, dh = hx - ly;
                if (dl >= -2147483648LL && dh <= 2147483647LL) { f->no_ovf[i] = 1; rlo = dl; rhi = dh; }
                else if (!wrap) { rlo = dl < -2147483648LL ? -2147483648LL : dl; rhi = dh > 2147483647LL ? 2147483647LL : dh; }
            }
        } else if (op == 2) {
            int64_t p0 = lx * ly, p1 = lx * hy, p2 = hx * ly, p3 = hx * hy;
            int64_t pl = p0; if (p1 < pl) pl = p1; if (p2 < pl) pl = p2; if (p3 < pl) pl = p3;
            int64_t ph = p0; if (p1 > ph) ph = p1; if (p2 > ph) ph = p2; if (p3 > ph) ph = p3;
            if (pl >= -2147483648LL && ph <= 2147483647LL) { f->no_ovf[i] = 1; rlo = pl; rhi = ph; }
            else if (!wrap) { rlo = pl < -2147483648LL ? -2147483648LL : pl; rhi = ph > 2147483647LL ? 2147483647LL : ph; }
        } else if (op == 10 || op == 11) {
            if (op == 10 && y == 128u) { rlo = lx; rhi = hx; }
            else {
                int64_t mx = (-lx > hx ? -lx : hx), my = (-ly > hy ? -ly : hy);
                int64_t m = mx > my ? mx : my;
                if (m < (1LL << 29)) {
                    int64_t b = 1; while (b <= m) b <<= 1;
                    rlo = (lx >= 0 && ly >= 0) ? 0 : -b;
                    rhi = b - 1;
                }
            }
        } else if (op == SELECT) {
            rlo = lx < ly ? lx : ly;
            rhi = hx > hy ? hx : hy;
            uint8_t flag = (uint8_t)(w >> 24);
            if (flag >= FIRST && flag < FIRST + i) {
                uint32_t cw = ops[flag - FIRST];
                unsigned cop = cw & 255u;
                uint8_t cx = (uint8_t)(cw >> 8), cy = (uint8_t)(cw >> 16);
                if (lx == hx && cx == y && cy == x) {
                    // min(y, C): y > C ? C : y (or >=)
                    if (cop == 18 || cop == 19) {
                        rlo = ly < lx ? ly : lx;
                        rhi = hy < hx ? hy : hx;
                    }
                    // max(y, C): y < C ? C : y (or <=)
                    if (cop == 16 || cop == 17) {
                        rlo = ly > lx ? ly : lx;
                        rhi = hy > hx ? hy : hx;
                    }
                }
            }
        } else if (op >= 12 && op <= 19) {
            rlo = 0; rhi = 1;
        }
        f->lo[id] = rlo;
        f->hi[id] = rhi;
    }
    // Statically decide SELECT comparisons proven always-true or always-false by [lo, hi] range analysis!
    for (size_t i = 0; i < count; ++i) {
        uint32_t w = ops[i];
        if ((w & 255u) != SELECT) continue;
        uint8_t flag = (uint8_t)(w >> 24);
        if (flag < FIRST || flag >= FIRST + i || !f->fused_cmp[flag - FIRST]) continue;
        uint32_t cw = ops[flag - FIRST];
        unsigned cop = cw & 255u;
        uint8_t cx = (uint8_t)(cw >> 8), cy = (uint8_t)(cw >> 16);
        int64_t clx = (cx >= 128) ? (int64_t)(cx - 128u) : f->lo[cx];
        int64_t chx = (cx >= 128) ? (int64_t)(cx - 128u) : f->hi[cx];
        int64_t cly = (cy >= 128) ? (int64_t)(cy - 128u) : f->lo[cy];
        int64_t chy = (cy >= 128) ? (int64_t)(cy - 128u) : f->hi[cy];
        int decided = 0;
        if (cop == 18) { if (clx > chy) decided = 1; else if (chx <= cly) decided = 2; }
        else if (cop == 19) { if (clx >= chy) decided = 1; else if (chx < cly) decided = 2; }
        else if (cop == 16) { if (chx < cly) decided = 1; else if (clx >= chy) decided = 2; }
        else if (cop == 17) { if (chx <= cly) decided = 1; else if (clx > chy) decided = 2; }
        else if (cop == 12 || cop == 14) { if (clx == chx && cly == chy && clx == cly) decided = 1; else if (chx < cly || chy < clx) decided = 2; }
        else if (cop == 13 || cop == 15) { if (chx < cly || chy < clx) decided = 1; else if (clx == chx && cly == chy && clx == cly) decided = 2; }
        if (!decided) continue;
        f->select_const[i] = (uint8_t)decided;
        f->select_no_eax[i] = 0;
        f->select_cmp_eax[i] = 0;
        uint8_t dead = (decided == 1) ? (uint8_t)(w >> 16) : (uint8_t)(w >> 8);
        if (dead >= FIRST && dead < FIRST + i && f->uses[dead] == 1 && f->last[dead] == i) {
            size_t di = (size_t)(dead - FIRST);
            unsigned dop = ops[di] & 255u;
            if (dop == LITERAL || f->no_ovf[di] || (dop <= 2 && flow_wrap(f, ops, di)) ||
                dop == 6 || dop == 7 || (dop >= 9 && dop <= 19)) {
                f->dead_op[di] = 1;
                f->uses[dead] = 0;
            }
        }
        uint8_t live = (decided == 1) ? (uint8_t)(w >> 8) : (uint8_t)(w >> 16);
        f->lo[FIRST + i] = (live >= 128) ? (int64_t)(live - 128u) : f->lo[live];
        f->hi[FIRST + i] = (live >= 128) ? (int64_t)(live - 128u) : f->hi[live];
    }
        // Detect commutative binary ops (add/mul/and/or/xor) whose rhs `y` is already live in eax
    // from the immediately preceding emitted op (e.g. `tax`: x + ((x*3) >> 5)) — saves spill + reload!
    for (size_t i = 1; i < count; ++i) {
        if (f->fused_cmp[i] || f->fused_lit[i]) continue;
        uint32_t w = ops[i];
        unsigned op = w & 255u;
        if (op != 0 && op != 1 && op != 2 && op != 9 && op != 10 && op != 11) continue;
        uint8_t x = (uint8_t)(w >> 8), y = (uint8_t)(w >> 16);
        if (x == y || y < FIRST || y >= FIRST + i) continue;
        if (op == 1 && (!f->no_ovf[i] || f->lo[y] <= -2147483648LL)) continue;
        size_t prev = i;
        while (prev > 0 && (f->fused_cmp[prev - 1] || f->fused_lit[prev - 1] || f->dead_op[prev - 1])) --prev;
        if (prev == 0 || (prev - 1) != (size_t)(y - FIRST)) continue;
        if (f->uses[y] == 1 && f->last[y] == i) {
            f->rhs_in_eax[i] = 1;
        }
    }
    // Detect terminal FOLD pattern: (acc * imm8 + X) | 0 where X is the immediately preceding value in eax!
    // Emits `imul r8d, r8d, c; add r8d, eax` directly (zero spill of X!).
    if (allow_fold_tail && count >= 4) {
        size_t t0 = count - 3, t1 = count - 2, t2 = count - 1;
        uint32_t w0 = ops[t0], w1 = ops[t1], w2 = ops[t2];
        if ((w0 & 255u) == 2 && (w0 >> 24) == 0 && ((w0 >> 8) & 255u) == 0 && ((w0 >> 16) & 255u) > 128 &&
            (w1 & 255u) == 0 && ((w1 >> 8) & 255u) == FIRST + t0 &&
            w2 == (10u | ((FIRST + t1) << 8) | (128u << 16)) &&
            f->uses[FIRST + t0] == 1 && f->uses[FIRST + t1] == 1) {
            uint8_t xval = (uint8_t)(w1 >> 16);
            size_t prev = t0;
            while (prev > 0 && (f->fused_cmp[prev - 1] || f->fused_lit[prev - 1] || f->dead_op[prev - 1])) --prev;
            if (xval >= FIRST && prev > 0 && (prev - 1) == (size_t)(xval - FIRST) &&
                f->uses[xval] == 1 && f->last[xval] == t1) {
                f->fold_r8_tail = 1;
                f->fold_r8_c = (uint8_t)((w0 >> 16) - 128u);
                f->uses[xval] = 0; // stays in eax directly into fold_r8_tail!
                f->uses[FIRST + t0] = 0;
                f->uses[FIRST + t1] = 0;
            }
        }
    }
    // Linear scan over scratch words only. A single use as next lhs (or fused SELECT no / commutative rhs)
    // stays in eax. Every other live value has a fixed checked slot.
    for (size_t i = 0; i < count; ++i) {
        unsigned id = FIRST+i;
        if (!f->uses[id]) continue;
        if (f->dead_op[i]) continue;
        size_t next_emitted = i + 1;
        while (next_emitted < count && (f->fused_cmp[next_emitted] || f->fused_lit[next_emitted] || f->dead_op[next_emitted])) ++next_emitted;
        if (next_emitted < count && f->select_no_eax[next_emitted] && (uint8_t)(ops[next_emitted] >> 16) == id) continue;
        if (next_emitted < count && f->rhs_in_eax[next_emitted] && (uint8_t)(ops[next_emitted] >> 16) == id) continue;
        if (f->uses[id] == 1 && next_emitted < count && f->last[id] == next_emitted &&
            ((ops[next_emitted] & 255u) != SELECT || f->select_const[next_emitted] == 1) &&
            (uint8_t)(ops[next_emitted] >> 8) == id) continue;
        if (f->uses[id] == 1 && next_emitted < count && f->last[id] == next_emitted &&
            f->select_const[next_emitted] == 2 && (uint8_t)(ops[next_emitted] >> 16) == id) continue;
        if (f->uses[id] == 1 && i + 2 < count && f->keep_eax_cmp[i + 2] && f->last[id] == i + 1) continue;
        unsigned r = FIRST;
        while (r < max_slot && f->until[r] > i) ++r;
        if (r == max_slot) return 0;
        f->slot[id] = r;
        f->until[r] = f->last[id];
    }
    return 1;
}

static int valid_flow(Flow *f, const uint32_t *ops, size_t count, uint32_t mode) {
    return valid_flow_lim(f, ops, count, HEADER-1, mode == FOLD);
}

// JS addition and multiplication by a small constant can narrow only
// into an actual int32 consumer. Two full products of int32s are not
// necessarily representable in binary64, even if later truncated.
static int flow_wrap(const Flow *f, const uint32_t *ops, size_t i) {
    unsigned code = ops[i] & 255;
    if (code == 2 && !(ops[i] & 0x808000u)) return 0;
    for (unsigned step = 0; step < 2; ++step) {
        if (f->uses[FIRST+i] != 1) return 0;
        i = f->last[FIRST+i];
        unsigned op = ops[i] & 255;
        if (op == 6 || op == 7 || (op >= 9 && op <= 11)) return 1;
        if (op > 1) return 0;
    }
    return 0;
}

static uint8_t reg_of(const Flow *f, uint8_t x) {
    return x >= FIRST && x < 128 ? f->slot[x] : x;
}

static int is_fused_lit(const Flow *f, uint8_t s) {
    return s >= FIRST && s < 128 && f->fused_lit[s - FIRST];
}

static void load_or_lit(Assembler *a, const Flow *f, const uint32_t *ops, uint8_t s, int right) {
    if (is_fused_lit(f, s)) {
        if (right) byte(a, 0x41);
        byte(a, right ? 0xb9 : 0xb8);
        word(a, ops[s - FIRST] >> 8);
    } else {
        load(a, reg_of(f, s), right);
    }
}

static void emit_fused_cmp(Assembler *a, const Flow *f, const uint32_t *ops, uint32_t cw, int cx_in_eax) {
    uint8_t ox = (uint8_t)(cw >> 8);
    uint8_t oy = (uint8_t)(cw >> 16);
    int r_cx;
    if (cx_in_eax) {
        r_cx = 0;
    } else if (is_fused_lit(f, ox)) {
        byte(a, 0x41); byte(a, 0xbb); word(a, ops[ox - FIRST] >> 8);
        r_cx = 11;
    } else {
        uint8_t rx = reg_of(f, ox);
        r_cx = reg_gpr(a, rx);
        if (r_cx < 0) {
            if (rx >= 128) { byte(a, 0x41); byte(a, 0xbb); word(a, rx - 128u); }
            else { byte(a, 0x44); byte(a, 0x8b); byte(a, 0x9f); word(a, rx * 8u); }
            r_cx = 11;
        }
    }
    if (is_fused_lit(f, oy)) {
        emit_cmp_imm32(a, r_cx, ops[oy - FIRST] >> 8);
    } else {
        uint8_t ry = reg_of(f, oy);
        if (ry >= 128) {
            if (r_cx >= 8) byte(a, 0x41);
            byte(a, 0x83); byte(a, (uint8_t)(0xf8 | (r_cx & 7))); byte(a, (uint8_t)(ry - 128u));
        } else {
            int r_cy = reg_gpr(a, ry);
            if (r_cy >= 0) {
                uint8_t rex = (uint8_t)(0x40 | ((r_cx >> 3) << 2) | (r_cy >> 3));
                if (rex != 0x40) byte(a, rex);
                byte(a, 0x3b); byte(a, (uint8_t)(0xc0 | ((r_cx & 7) << 3) | (r_cy & 7)));
            } else {
                if (r_cx >= 8) byte(a, 0x44);
                byte(a, 0x3b); byte(a, (uint8_t)(0x87 | ((r_cx & 7) << 3))); word(a, ry * 8u);
            }
        }
    }
}

static int emit_flow(Assembler *a, Flow *f, const uint32_t *ops, size_t count, uint32_t mode) {
    size_t skip = 0;
    size_t emit_end = (mode == FOLD && f->fold_r8_tail) ? (count - 3) : count;
    size_t last_eax_op = (size_t)-1;
    for (size_t i = 0; i < emit_end; ++i) {
        if (f->fused_cmp[i] || f->fused_lit[i] || f->dead_op[i]) continue;
        uint32_t w = ops[i];
        uint8_t op = w, x = w >> 8, y = w >> 16;
        if (op == LITERAL) {
            byte(a, 0xb8); word(a, w >> 8);
        } else if (op == KEEP && x >= FIRST && x < 128 && f->fused_cmp[x - FIRST]) {
            static const uint8_t inv_jcc[8] = {0x85, 0x84, 0x85, 0x84, 0x8d, 0x8f, 0x8e, 0x8c};
            uint32_t cw = ops[x - FIRST];
            uint8_t rel = (uint8_t)(cw & 255u);
            emit_fused_cmp(a, f, ops, cw, f->keep_eax_cmp[i]);
            byte(a, 0x0f); byte(a, inv_jcc[rel - 12]); skip = a->len; word(a, 0);
        } else if (op == SELECT && f->select_const[i]) {
            uint8_t live = (f->select_const[i] == 1) ? x : y;
            if (!(live >= FIRST && live < 128 && (size_t)(live - FIRST) == last_eax_op)) {
                load_or_lit(a, f, ops, live, 0);
            }
        } else if (op == SELECT && f->select_no_eax[i]) {
            // `no` (y) is already live in eax! Keep it in eax, put `yes` (x) in r_yes,
            // emit fused cmp, and cmov<cond> eax, r_yes (zero spills!).
            static const uint8_t pos_cmov[8] = {0x44, 0x45, 0x44, 0x45, 0x4c, 0x4e, 0x4f, 0x4d};
            uint8_t flag = (uint8_t)(w >> 24);
            uint32_t cw = ops[flag - FIRST];
            uint8_t rel = (uint8_t)(cw & 255u);
            int r_yes;
            if (is_fused_lit(f, x) || x >= 128) {
                load_or_lit(a, f, ops, x, 1);
                r_yes = 9;
            } else {
                uint8_t rx_yes = reg_of(f, x);
                r_yes = reg_gpr(a, rx_yes);
                if (r_yes < 0) { load(a, rx_yes, 1); r_yes = 9; }
            }
            emit_fused_cmp(a, f, ops, cw, f->select_cmp_eax[i]);
            if (r_yes >= 8) byte(a, 0x41);
            byte(a, 0x0f); byte(a, pos_cmov[rel - 12]); byte(a, (uint8_t)(0xc0 | (r_yes & 7)));
        } else if (f->rhs_in_eax[i]) {
            // Commutative op (or safe sub: neg eax; add eax, x) whose rhs `y` is already live in eax!
            unsigned eop = op;
            if (op == 1) {
                byte(a, 0xf7); byte(a, 0xd8); // neg eax (safe: lo[y] > INT32_MIN && no_ovf)
                eop = 0;
            }
            int wrap = (eop <= 2 && flow_wrap(f, ops, i));
            int no_ovf = (eop <= 2 && (wrap || f->no_ovf[i]));
            int pos_f = (x > 128 || y > 128 ||
                (is_fused_lit(f, x) && (ops[x - FIRST] >> 8) > 0) ||
                (is_fused_lit(f, y) && (ops[y - FIRST] >> 8) > 0) ||
                ((x < SLOTS && f->lo[x] >= 0) && (y < SLOTS && f->lo[y] >= 0)) ||
                x == y);
            if (is_fused_lit(f, x)) {
                if (!binary_imm32(a, eop, ops[x - FIRST] >> 8, no_ovf, wrap, y < SLOTS && f->lo[y] >= 0)) return 0;
            } else if (!binary(a, eop, reg_of(f, x), no_ovf, wrap, pos_f)) return 0;
        } else {
            int need_load_x = !(x >= FIRST && x < 128 && (size_t)(x - FIRST) == last_eax_op);
            if (last_eax_op == (size_t)-1 && a->elem_in_eax && x == 2) need_load_x = 0;
            int can_no_ovf = (op <= 2 && (flow_wrap(f, ops, i) || f->no_ovf[i]));
            // 1-instruction lea eax, [r_x + imm8] when adding small imm to a GPR with no overflow.
            if (op == 0 && need_load_x && y >= 128 && can_no_ovf && !is_fused_lit(f, x)) {
                int r_x = reg_gpr(a, reg_of(f, x));
                if (r_x >= 0) {
                    emit_lea_add_imm8(a, r_x, (uint8_t)(y - 128u));
                    goto store_slot;
                }
            }
            if (need_load_x) load_or_lit(a, f, ops, x, 0);
            if (op == SELECT) {
                // Both expressions are pure, side-effect-free integers.
                // A failed guard even in the cold arm exits the batch.
                uint8_t flag = (uint8_t)(w >> 24);
                if (flag >= FIRST && flag < 128 && f->fused_cmp[flag - FIRST]) {
                    static const uint8_t inv_cmov[8] = {0x45, 0x44, 0x45, 0x44, 0x4d, 0x4f, 0x4e, 0x4c};
                    uint32_t cw = ops[flag - FIRST];
                    uint8_t rel = (uint8_t)(cw & 255u);
                    int r_no;
                    if (is_fused_lit(f, y) || y >= 128) {
                        load_or_lit(a, f, ops, y, 1);
                        r_no = 9;
                    } else {
                        uint8_t ry_no = reg_of(f, y);
                        r_no = reg_gpr(a, ry_no);
                        if (r_no < 0) { load(a, ry_no, 1); r_no = 9; }
                    }
                    emit_fused_cmp(a, f, ops, cw, 0);
                    if (r_no >= 8) byte(a, 0x41);
                    byte(a, 0x0f); byte(a, inv_cmov[rel - 12]); byte(a, (uint8_t)(0xc0 | (r_no & 7)));
                } else {
                    load_or_lit(a, f, ops, flag, 1);
                    byte(a, 0x45); byte(a, 0x85); byte(a, 0xc9); // test r9d,r9d
                    load_or_lit(a, f, ops, y, 1); // mov preserves flags
                    byte(a, 0x41); byte(a, 0x0f); byte(a, 0x44); byte(a, 0xc1);
                }
            } else if (op == KEEP) {
                byte(a, 0x85); byte(a, 0xc0);
                byte(a, 0x0f); byte(a, 0x84); skip = a->len; word(a, 0);
            } else if (op == 4 || op == 5) {
                // Nonnegative dividend, positive literal divisor 1..127.
                // Exact 31-bit unsigned reciprocal multiply (zero div instructions).
                if (op == 5 && (f->uses[FIRST+i] != 1 ||
                    ops[f->last[FIRST+i]] != (10u | ((FIRST+i)<<8) | (128u<<16)))) return 0;
                int x_nonneg = (x >= 128) ? 1 : (x < SLOTS && f->lo[x] >= 0);
                if (!x_nonneg) { byte(a, 0x85); byte(a, 0xc0); exit_if(a, 0x88); } // test eax,eax; js exit
                uint32_t d = (uint32_t)(y - 128u);
                if (d == 1u) {
                    if (op == 4) { byte(a, 0x31); byte(a, 0xc0); } // xor eax,eax
                } else if ((d & (d - 1u)) == 0u) {
                    uint8_t sh = 0;
                    while ((1u << sh) < d) ++sh;
                    if (op == 4) { byte(a, 0x83); byte(a, 0xe0); byte(a, (uint8_t)(d - 1u)); } // and eax, d-1
                    else { byte(a, 0xc1); byte(a, 0xe8); byte(a, sh); } // shr eax, sh
                } else {
                    unsigned L = 0;
                    while ((1u << (L + 1u)) < d) ++L;
                    uint32_t M = (uint32_t)(((1ULL << (32u + L)) + d - 1u) / d);
                    if (op == 4) { byte(a, 0x41); byte(a, 0x89); byte(a, 0xc3); } // mov r11d,eax
                    byte(a, 0x41); byte(a, 0xb9); word(a, M); // mov r9d,M (zero-extends r9)
                    byte(a, 0x49); byte(a, 0x0f); byte(a, 0xaf); byte(a, 0xc1); // imul rax,r9
                    byte(a, 0x48); byte(a, 0xc1); byte(a, 0xe8); byte(a, (uint8_t)(32u + L)); // shr rax,32+L
                    if (op == 4) {
                        if (d == 3u || d == 5u || d == 9u) {
                            uint8_t sib = d == 3u ? 0x40 : (d == 5u ? 0x80 : 0xc0);
                            byte(a, 0x8d); byte(a, 0x04); byte(a, sib); // 1-cycle lea eax, [rax + rax*{2,4,8}]
                        } else {
                            byte(a, 0x6b); byte(a, 0xc0); byte(a, (uint8_t)d); // imul eax,eax,d
                        }
                        byte(a, 0x41); byte(a, 0x29); byte(a, 0xc3); // sub r11d,eax
                        byte(a, 0x44); byte(a, 0x89); byte(a, 0xd8); // mov eax,r11d
                    }
                }
            } else {
                int wrap = (op <= 2 && flow_wrap(f, ops, i));
                int no_ovf = (op <= 2 && (wrap || f->no_ovf[i]));
                int pos_f = (x > 128 || y > 128 ||
                    (is_fused_lit(f, x) && (ops[x - FIRST] >> 8) > 0) ||
                    (is_fused_lit(f, y) && (ops[y - FIRST] >> 8) > 0) ||
                    ((x < SLOTS && f->lo[x] >= 0) && (y < SLOTS && f->lo[y] >= 0)) ||
                    x == y);
                if (is_fused_lit(f, y)) {
                    if (!binary_imm32(a, op, ops[y - FIRST] >> 8, no_ovf, wrap, x < SLOTS && f->lo[x] >= 0)) return 0;
                } else if (!binary(a, op, reg_of(f, y), no_ovf, wrap, pos_f)) return 0;
            }
        }
store_slot:
        if (op != KEEP) last_eax_op = i;
        if (f->slot[FIRST+i]) {
            uint8_t sl = f->slot[FIRST+i];
            if (a->reg_pool > 0 && sl >= FIRST && sl < (uint8_t)(FIRST + a->reg_pool)) {
                emit_mov32(a, g_pool_reg[sl - FIRST], 0);
            } else {
                byte(a, 0x89); byte(a, 0x87); word(a, 8u * sl);
            }
        }
    }
    if (mode == TRANSFORM) {
        byte(a, 0x89); byte(a, 0x06); // mov [rsi],eax
        byte(a, 0x41); byte(a, 0xff); byte(a, 0xc0); // inc r8d (kept)
        if (skip) { byte(a, 0xeb); byte(a, 7); }
    } else {
        if (f->fold_r8_tail) {
            // Direct `r8d = r8d * c + eax` (zero spill of last stage!).
            uint8_t c = f->fold_r8_c;
            byte(a, 0x45); byte(a, 0x6b); byte(a, 0xc0); byte(a, c); // imul r8d, r8d, imm8
            byte(a, 0x41); byte(a, 0x01); byte(a, 0xc0); // add r8d, eax
        } else {
            byte(a, 0x41); byte(a, 0x89); byte(a, 0xc0);
        }
        // Keep the accepted count for charging later callback stages
        // and backedges. Header word 31 is reserved, never a spill.
        if (skip) {
            if (a->kept_in_ecx) { byte(a, 0xff); byte(a, 0xc1); } // inc ecx
            else { byte(a, 0xff); byte(a, 0x87); word(a, 31*8); }
        }
    }
    if (skip) {
        if (!patch_rel32(a, skip, a->len)) return 0;
        // Rejected private lanes have a cleared tag, never an address.
        if (mode == TRANSFORM) { byte(a, 0xc7); byte(a, 0x46); byte(a, 4); word(a, 0); }
    }
    return !a->overflow;
}

// Each SSA word: operator | left << 8 | right << 16. The implicit
// destination is FIRST+i. The last result becomes the next accumulator.

// Outer operand loader for NESTED mode:
// 0 -> r12d (outer acc), 1 -> r13d (outer counter), 2 -> r10d (inner result),
// 3..5 -> packet[21..23], 11..17 -> packet[24..30], >=128 -> literal.
static int load_outer(Assembler *a, uint8_t src, int right) {
    if (src >= 128) {
        if (right) byte(a, 0x41);
        byte(a, right ? 0xb9 : 0xb8);
        word(a, src - 128u);
        return 1;
    }
    if (src == 0) {
        // mov eax, r12d (44 89 e0) or mov r9d, r12d (45 89 e1)
        byte(a, right ? 0x45 : 0x44); byte(a, 0x89); byte(a, right ? 0xe1 : 0xe0);
        return 1;
    }
    if (src == 1) {
        // mov eax, r13d (44 89 e8) or mov r9d, r13d (45 89 e9)
        byte(a, right ? 0x45 : 0x44); byte(a, 0x89); byte(a, right ? 0xe9 : 0xe8);
        return 1;
    }
    if (src == 2) {
        // mov eax, r10d (44 89 d0) or mov r9d, r10d (45 89 d1)
        byte(a, right ? 0x45 : 0x44); byte(a, 0x89); byte(a, right ? 0xd1 : 0xd0);
        return 1;
    }
    unsigned slot = 0;
    if (src >= 3 && src <= 5) slot = 18u + src;       // 21..23
    else if (src >= FIRST && src < FIRST + 7) slot = 13u + src; // 24..30
    else return 0;
    if (right) byte(a, 0x44);
    byte(a, 0x8b); byte(a, right ? 0x8f : 0x87);
    word(a, slot * 8u);
    return 1;
}

static int binary_outer(Assembler *a, unsigned op, uint8_t rhs, int truncate, int positive_factor) {
    if (op == 6 || op == 7) {
        if (rhs < 128) return 0;
        byte(a, 0xc1); byte(a, op == 6 ? 0xe0 : 0xf8); byte(a, rhs & 31);
        return 1;
    }
    if (rhs >= 128) {
        uint8_t imm = (uint8_t)(rhs - 128u);
        if (op == 10 && imm == 0) return 1; // x | 0 is a no-op
        if (op == 0 || op == 1 || op == 9 || op == 10 || op == 11) {
            static const uint8_t ext[12] = {0xc0, 0xe8, 0, 0, 0, 0, 0, 0, 0, 0xe0, 0xc8, 0xf0};
            byte(a, 0x83); byte(a, ext[op]); byte(a, imm);
            if (!truncate && op <= 1) exit_if(a, 0x80);
            return 1;
        }
        if (op == 2 || op == 3) {
            if (truncate && op == 2 && (imm == 3 || imm == 5 || imm == 9)) {
                uint8_t sib = imm == 3 ? 0x40 : (imm == 5 ? 0x80 : 0xc0);
                byte(a, 0x8d); byte(a, 0x04); byte(a, sib);
                return 1;
            }
            if (truncate && op == 2 && (imm == 17 || imm == 33)) {
                byte(a, 0x41); byte(a, 0x89); byte(a, 0xc1); // mov r9d, eax
                byte(a, 0xc1); byte(a, 0xe0); byte(a, imm == 17 ? 4 : 5); // shl eax, 4|5
                byte(a, 0x41); byte(a, 0x03); byte(a, 0xc1); // add eax, r9d
                return 1;
            }
            byte(a, 0x6b); byte(a, 0xc0); byte(a, imm);
            if (!truncate) {
                exit_if(a, 0x80);
                if (op == 2 && !positive_factor) { byte(a, 0x85); byte(a, 0xc0); exit_if(a, 0x84); }
            }
            return 1;
        }
    }
    int rg = (rhs == 0) ? 12 : (rhs == 1 ? 13 : (rhs == 2 ? 10 : -1));
    if (rg < 0) { if (!load_outer(a, rhs, 1)) return 0; rg = 9; }
    byte(a, 0x41);
    switch (op) {
    case 0: byte(a, 0x03); break;
    case 1: byte(a, 0x2b); break;
    case 2: case 3: byte(a, 0x0f); byte(a, 0xaf); break;
    case 9: byte(a, 0x23); break;
    case 10: byte(a, 0x0b); break;
    case 11: byte(a, 0x33); break;
    default: return 0;
    }
    byte(a, (uint8_t)(0xc0 | (rg & 7)));
    if (truncate) return 1;
    if (op <= 3) exit_if(a, 0x80);
    if (op == 2 && !positive_factor) {
        byte(a, 0x85); byte(a, 0xc0); exit_if(a, 0x84);
    }
    return 1;
}


// --- AVX2 8-wide SIMD auto-vectorization for Mode 6 NESTED pipelines ---
// Soundly proves overflow-freedom via 64-bit interval range analysis on bounded inputs
// (|elem| <= 2^20, |lane| <= 2^20), with automatic runtime fallback to scalar x86-64
// when any input is out of range, plus scalar tail for inner_len & 7 elements.
static int has_avx2(void) {
    uint32_t eax, ebx, ecx, edx;
    __asm__ volatile("cpuid" : "=a"(eax), "=b"(ebx), "=c"(ecx), "=d"(edx) : "a"(1), "c"(0));
    if ((ecx & ((1u << 27) | (1u << 28))) != ((1u << 27) | (1u << 28))) return 0; // OSXSAVE + AVX
    uint32_t xcr0_lo, xcr0_hi;
    __asm__ volatile(".byte 0x0f, 0x01, 0xd0" : "=a"(xcr0_lo), "=d"(xcr0_hi) : "c"(0)); // xgetbv(0)
    if ((xcr0_lo & 6u) != 6u) return 0; // OS saves XMM + YMM state
    __asm__ volatile("cpuid" : "=a"(eax), "=b"(ebx), "=c"(ecx), "=d"(edx) : "a"(0), "c"(0));
    if (eax < 7u) return 0;
    __asm__ volatile("cpuid" : "=a"(eax), "=b"(ebx), "=c"(ecx), "=d"(edx) : "a"(7), "c"(0));
    return (ebx & (1u << 5)) != 0; // AVX2
}

static void vex3_rr(Assembler *a, uint8_t mmmmm, uint8_t W, uint8_t vvvv, uint8_t L, uint8_t pp, uint8_t reg, uint8_t rm, uint8_t op) {
    uint8_t b1 = (uint8_t)(((reg & 8) ? 0 : 0x80) | 0x40 | ((rm & 8) ? 0 : 0x20) | (mmmmm & 31));
    uint8_t b2 = (uint8_t)(((W & 1) << 7) | (((~vvvv) & 15) << 3) | ((L & 1) << 2) | (pp & 3));
    byte(a, 0xc4); byte(a, b1); byte(a, b2); byte(a, op);
    byte(a, (uint8_t)(0xc0 | ((reg & 7) << 3) | (rm & 7)));
}

static void vmovdqa(Assembler *a, uint8_t dst, uint8_t src) {
    if (dst != src) vex3_rr(a, 1, 0, 0, 1, 1, dst, src, 0x6f);
}

static void vbcast_imm32(Assembler *a, uint8_t ymm_dst, uint32_t imm) {
    byte(a, 0x41); byte(a, 0xb9); word(a, imm); // mov r9d, imm32
    vex3_rr(a, 1, 0, 0, 0, 1, ymm_dst, 9, 0x6e); // vmovd xmm_dst, r9d
    vex3_rr(a, 2, 0, 0, 1, 1, ymm_dst, ymm_dst, 0x58); // vpbroadcastd ymm_dst, xmm_dst
}

static void vbcast_gpr(Assembler *a, uint8_t ymm_dst, uint8_t gpr) {
    vex3_rr(a, 1, 0, 0, 0, 1, ymm_dst, gpr, 0x6e); // vmovd xmm_dst, gpr
    vex3_rr(a, 2, 0, 0, 1, 1, ymm_dst, ymm_dst, 0x58); // vpbroadcastd ymm_dst, xmm_dst
}

// Load 256-bit ymm from [rsp + disp8] (disp8 >= 0, <= 127)
static void vload_rsp(Assembler *a, uint8_t reg, uint8_t disp8) {
    uint8_t b1 = (uint8_t)(((reg & 8) ? 0 : 0x80) | 0x40 | 0x20 | 1);
    uint8_t b2 = (uint8_t)((0xf << 3) | 4 | 2); // F3 0F 6F
    byte(a, 0xc4); byte(a, b1); byte(a, b2); byte(a, 0x6f);
    byte(a, (uint8_t)(0x44 | ((reg & 7) << 3))); byte(a, 0x24); byte(a, disp8);
}

// Store 256-bit ymm to [rsp + disp8]
static void vstore_rsp(Assembler *a, uint8_t disp8, uint8_t reg) {
    uint8_t b1 = (uint8_t)(((reg & 8) ? 0 : 0x80) | 0x40 | 0x20 | 1);
    uint8_t b2 = (uint8_t)((0xf << 3) | 4 | 2); // F3 0F 7F
    byte(a, 0xc4); byte(a, b1); byte(a, b2); byte(a, 0x7f);
    byte(a, (uint8_t)(0x44 | ((reg & 7) << 3))); byte(a, 0x24); byte(a, disp8);
}

// Check whether inner_ops can run in 8-wide AVX2 with bounded inputs |x| <= 2^20.
// Populates `af` with tightened ranges and verifies every add/sub/mul is overflow-free
// and every live value fits in 5 ymm pool regs + 6 ymm hoisted lanes.
static int can_vectorize_nested(Flow *af, const uint32_t *ops, size_t count,
                                uint8_t *lane_ymm_out, uint8_t *hoist_lanes_out, int *hoist_n_out,
                                int *has_keep_out, int *max_pool_out, uint8_t *elem_ymm_out) {
    if (!has_avx2()) return 0;
    memset(af, 0, sizeof *af);
    if (!valid_flow_lim(af, ops, count, FIRST + 5, 1)) return 0;
    if (!af->fold_r8_tail || af->fold_r8_c == 0 || af->fold_r8_c > 127) return 0;
    int has_keep = 0, max_pool = 0;
    unsigned lane_mask = 0;
    for (size_t i = 0; i < count; ++i) {
        uint32_t w = ops[i];
        unsigned op = w & 255u;
        if (op == KEEP) { if (has_keep) return 0; has_keep = 1; }
        if (af->slot[FIRST + i]) {
            int p = (int)(af->slot[FIRST + i] - FIRST + 1u);
            if (p > max_pool) max_pool = p;
        }
        if (op == LITERAL) continue;
        unsigned lim_j = (op == SELECT) ? 24u : (op == KEEP ? 8u : 16u);
        for (unsigned j = 8u; j <= lim_j; j += 8u) {
            uint8_t src = (uint8_t)((w >> j) & 255u);
            if (src == 1u) return 0; // uses index
            if (src == 0u && i < count - 3) return 0; // reads acc mid-loop
            if (src >= 3u && src <= 10u) lane_mask |= 1u << src;
        }
    }
    if (max_pool > 5) return 0;
    // Assign hoisted input lanes to ymm5..ymm10 (up to 6 lanes).
    memset(lane_ymm_out, 0, 11);
    int hn = 0;
    for (uint8_t ln = 3; ln <= 10; ++ln) {
        if (lane_mask & (1u << ln)) {
            if (hn >= 6) return 0;
            lane_ymm_out[ln] = (uint8_t)(5 + hn);
            hoist_lanes_out[hn++] = ln;
        }
    }
    // Re-run 64-bit interval range analysis assuming |elem| <= 2^20 and |lane| <= 2^20!
    // Every op before fold_r8_tail (0 .. count-4) must be provably overflow-free (or wrap).
    const int64_t BND = 1048576LL; // 2^20
    for (unsigned s = 0; s < FIRST; ++s) { af->lo[s] = -BND; af->hi[s] = BND; }
    for (size_t i = 0; i < count - 3; ++i) {
        if (af->dead_op[i]) continue;
        uint32_t w = ops[i];
        unsigned op = w & 255u;
        uint8_t x = (uint8_t)(w >> 8), y = (uint8_t)(w >> 16);
        unsigned id = FIRST + (unsigned)i;
        int64_t lx = (x >= 128) ? (int64_t)(x - 128u) : af->lo[x];
        int64_t hx = (x >= 128) ? (int64_t)(x - 128u) : af->hi[x];
        int64_t ly = (y >= 128) ? (int64_t)(y - 128u) : af->lo[y];
        int64_t hy = (y >= 128) ? (int64_t)(y - 128u) : af->hi[y];
        int64_t rlo = -2147483648LL, rhi = 2147483647LL;
        int wrap = (op <= 2) && flow_wrap(af, ops, i);
        if (op == LITERAL) {
            int64_t v = (int64_t)(w >> 8);
            rlo = v; rhi = v;
        } else if (op == 4) {
            if (y <= 128u) return 0;
            int64_t d = (int64_t)(y - 128u);
            rlo = 0; rhi = d - 1;
        } else if (op == 5) {
            if (y <= 128u) return 0;
            if (af->uses[FIRST + i] != 1 ||
                ops[af->last[FIRST + i]] != (10u | ((FIRST + i) << 8) | (128u << 16))) return 0;
            int64_t d = (int64_t)(y - 128u);
            int64_t al = lx > 0 ? lx : 0, ah = hx > 0 ? hx : 0;
            rlo = al / d; rhi = ah / d;
        } else if (op == 9) {
            if (lx >= 0 && ly >= 0) { rlo = 0; rhi = hx < hy ? hx : hy; }
            else if (lx >= 0) { rlo = 0; rhi = hx; }
            else if (ly >= 0) { rlo = 0; rhi = hy; }
            else {
                int64_t mx = (-lx > hx ? -lx : hx), my = (-ly > hy ? -ly : hy);
                int64_t m = mx > my ? mx : my;
                if (m < (1LL << 29)) { int64_t b = 1; while (b <= m) b <<= 1; rlo = -b; rhi = b - 1; }
            }
        } else if (op == 7) {
            unsigned sh = (unsigned)(y - 128u) & 31u;
            rlo = lx >> sh; rhi = hx >> sh;
        } else if (op == 6) {
            unsigned sh = (unsigned)(y - 128u) & 31u;
            if (sh < 31) {
                int64_t a = lx * (1LL << sh), b = hx * (1LL << sh);
                if (a >= -2147483648LL && b <= 2147483647LL) { rlo = a; rhi = b; }
            }
        } else if (op == 0) {
            int64_t sl = lx + ly, sh = hx + hy;
            if (sl >= -2147483648LL && sh <= 2147483647LL) { af->no_ovf[i] = 1; rlo = sl; rhi = sh; }
            else if (!wrap) return 0; // could overflow int32!
        } else if (op == 1) {
            int is_rebate = (y >= FIRST && y < FIRST + i && (ops[y - FIRST] & 255u) == 7u &&
                ((ops[y - FIRST] >> 8) & 255u) == x && ((ops[y - FIRST] >> 16) & 255u) > 128u);
            if (is_rebate) {
                unsigned sh = (unsigned)((ops[y - FIRST] >> 16) - 128u) & 31u;
                af->no_ovf[i] = 1; rlo = lx - (lx >> sh); rhi = hx - (hx >> sh);
            } else {
                int64_t dl = lx - hy, dh = hx - ly;
                if (dl >= -2147483648LL && dh <= 2147483647LL) { af->no_ovf[i] = 1; rlo = dl; rhi = dh; }
                else if (!wrap) return 0;
            }
        } else if (op == 2) {
            int64_t p0 = lx * ly, p1 = lx * hy, p2 = hx * ly, p3 = hx * hy;
            int64_t pl = p0; if (p1 < pl) pl = p1; if (p2 < pl) pl = p2; if (p3 < pl) pl = p3;
            int64_t ph = p0; if (p1 > ph) ph = p1; if (p2 > ph) ph = p2; if (p3 > ph) ph = p3;
            if (pl >= -2147483648LL && ph <= 2147483647LL) {
                // Also ensure no signed -0 product when !wrap: require nonneg or strictly positive factor.
                if (!wrap && !(lx > 0 || ly > 0 || (lx >= 0 && ly >= 0))) return 0;
                af->no_ovf[i] = 1; rlo = pl; rhi = ph;
            } else if (!wrap) return 0;
        } else if (op == 10 || op == 11) {
            if (op == 10 && y == 128u) { rlo = lx; rhi = hx; }
            else {
                int64_t mx = (-lx > hx ? -lx : hx), my = (-ly > hy ? -ly : hy);
                int64_t m = mx > my ? mx : my;
                if (m < (1LL << 29)) {
                    int64_t b = 1; while (b <= m) b <<= 1;
                    rlo = (lx >= 0 && ly >= 0) ? 0 : -b;
                    rhi = b - 1;
                }
            }
        } else if (op == SELECT) {
            if (af->select_const[i]) {
                uint8_t live = (af->select_const[i] == 1) ? x : y;
                rlo = (live >= 128) ? (int64_t)(live - 128u) : af->lo[live];
                rhi = (live >= 128) ? (int64_t)(live - 128u) : af->hi[live];
            } else {
                rlo = lx < ly ? lx : ly; rhi = hx > hy ? hx : hy;
                uint8_t flag = (uint8_t)(w >> 24);
                if (flag >= FIRST && flag < FIRST + i) {
                    uint32_t cw = ops[flag - FIRST];
                    unsigned cop = cw & 255u;
                    uint8_t cx = (uint8_t)(cw >> 8), cy = (uint8_t)(cw >> 16);
                    if (lx == hx && cx == y && cy == x) {
                        if (cop == 18 || cop == 19) { rlo = ly < lx ? ly : lx; rhi = hy < hx ? hy : hx; }
                        if (cop == 16 || cop == 17) { rlo = ly > lx ? ly : lx; rhi = hy > hx ? hy : hx; }
                    }
                }
            }
        } else if (op >= 12 && op <= 19) {
            rlo = 0; rhi = 1;
        } else if (op == KEEP) {
            // Validated
        } else {
            return 0;
        }
        af->lo[id] = rlo;
        af->hi[id] = rhi;
    }
    // Verify elem (src 2) and SSA temp liveness in ymm0 vs spill regs ymm11..ymm15.
    int elem_clobbered = 0, need_elem_save = 0;
    size_t sim_last = (size_t)-1;
    for (size_t i = 0; i < count - 3; ++i) {
        if (af->fused_cmp[i] || af->fused_lit[i] || af->dead_op[i]) continue;
        uint32_t w = ops[i];
        unsigned op = w & 255u;
        uint8_t srcs[5]; int ns = 0;
        if (op == KEEP) {
            uint8_t x = (uint8_t)(w >> 8);
            if (x >= FIRST && x < 128 && af->fused_cmp[x - FIRST]) {
                uint32_t cw = ops[x - FIRST];
                srcs[ns++] = (uint8_t)(cw >> 8); srcs[ns++] = (uint8_t)(cw >> 16);
            } else { srcs[ns++] = x; }
        } else if (op == SELECT && af->select_const[i]) {
            srcs[ns++] = (af->select_const[i] == 1) ? (uint8_t)(w >> 8) : (uint8_t)(w >> 16);
        } else if (op == SELECT) {
            srcs[ns++] = (uint8_t)(w >> 8); srcs[ns++] = (uint8_t)(w >> 16);
            uint8_t fl = (uint8_t)(w >> 24);
            if (fl >= FIRST && fl < 128 && af->fused_cmp[fl - FIRST]) {
                uint32_t cw = ops[fl - FIRST];
                srcs[ns++] = (uint8_t)(cw >> 8); srcs[ns++] = (uint8_t)(cw >> 16);
            } else { srcs[ns++] = fl; }
        } else if (op != LITERAL) {
            srcs[ns++] = (uint8_t)(w >> 8);
            if (op != 4 && op != 5 && op != 6 && op != 7 && !(op == 10 && ((w >> 16) & 255u) == 128u)) {
                srcs[ns++] = (uint8_t)(w >> 16);
            }
        }
        for (int k = 0; k < ns; ++k) {
            uint8_t s = srcs[k];
            if (s == 2u && elem_clobbered) need_elem_save = 1;
            if (s >= FIRST && s < 128 && !is_fused_lit(af, s)) {
                if ((size_t)(s - FIRST) != sim_last && af->slot[s] < FIRST) return 0;
            }
        }
        if (op != KEEP) { elem_clobbered = 1; sim_last = i; }
    }
    uint8_t elem_ymm = 0;
    if (need_elem_save) {
        if (max_pool >= 5) return 0;
        elem_ymm = (uint8_t)(11 + max_pool);
        max_pool += 1;
    }
    *hoist_n_out = hn;
    *has_keep_out = has_keep;
    *max_pool_out = max_pool;
    *elem_ymm_out = elem_ymm;
    return 1;
}

static uint8_t avx_src_reg(const Flow *f, const uint32_t *ops, const uint8_t *lane_ymm, uint8_t elem_ymm, uint8_t s, size_t last_op, int *is_imm, uint32_t *imm_val) {
    *is_imm = 0;
    if (s >= 128) { *is_imm = 1; *imm_val = (uint32_t)(s - 128u); return 0; }
    if (is_fused_lit(f, s)) { *is_imm = 1; *imm_val = ops[s - FIRST] >> 8; return 0; }
    if (s >= 3 && s <= 10) return lane_ymm[s];
    if (s >= FIRST && (size_t)(s - FIRST) == last_op) return 0; // live in ymm0!
    if (s >= FIRST && f->slot[s] >= FIRST) return (uint8_t)(11 + (f->slot[s] - FIRST));
    return elem_ymm; // elem (s == 2): ymm0 if unmodified, or saved pool reg
}

// Compute 8-wide comparison mask into `dst` (all-1s where cx <rel> cy is TRUE, all-0s where FALSE).
// Uses `tmp` if needed (does not clobber dst/cx/cy unless equal).
static void emit_avx_cmp(Assembler *a, const Flow *f, const uint32_t *ops, const uint8_t *lane_ymm, uint8_t elem_ymm,
                         uint32_t cw, size_t last_op, uint8_t dst, uint8_t tmp) {
    unsigned rel = cw & 255u;
    uint8_t cx = (uint8_t)(cw >> 8), cy = (uint8_t)(cw >> 16);
    int ix = 0, iy = 0; uint32_t vx = 0, vy = 0;
    uint8_t rx = avx_src_reg(f, ops, lane_ymm, elem_ymm, cx, last_op, &ix, &vx);
    uint8_t ry = avx_src_reg(f, ops, lane_ymm, elem_ymm, cy, last_op, &iy, &vy);
    if (ix) {
        uint8_t tx = (!iy && ry == dst) ? tmp : dst;
        vbcast_imm32(a, tx, vx);
        rx = tx;
    }
    if (iy) { vbcast_imm32(a, tmp, vy); ry = tmp; }
    // rel: 12==, 13!=, 14===, 15!==, 16<, 17<=, 18>, 19>=
    int invert = 0;
    if (rel == 12 || rel == 14) {
        vex3_rr(a, 1, 0, rx, 1, 1, dst, ry, 0x76); // vpcmpeqd dst, rx, ry
    } else if (rel == 13 || rel == 15) {
        vex3_rr(a, 1, 0, rx, 1, 1, dst, ry, 0x76); // vpcmpeqd
        invert = 1;
    } else if (rel == 18) { // cx > cy
        vex3_rr(a, 1, 0, rx, 1, 1, dst, ry, 0x66); // vpcmpgtd dst, rx, ry
    } else if (rel == 16) { // cx < cy  <=>  cy > cx
        vex3_rr(a, 1, 0, ry, 1, 1, dst, rx, 0x66); // vpcmpgtd dst, ry, rx
    } else if (rel == 17) { // cx <= cy <=> !(cx > cy)
        vex3_rr(a, 1, 0, rx, 1, 1, dst, ry, 0x66);
        invert = 1;
    } else { // 19: cx >= cy <=> !(cy > cx)
        vex3_rr(a, 1, 0, ry, 1, 1, dst, rx, 0x66);
        invert = 1;
    }
    if (invert) {
        vex3_rr(a, 1, 0, tmp, 1, 1, tmp, tmp, 0x76); // vpcmpeqd tmp, tmp, tmp (all-1s)
        vex3_rr(a, 1, 0, dst, 1, 1, dst, tmp, 0xef); // vpxor dst, dst, tmp
    }
}

// Emit AVX2 8-wide body for ops[0..count-4] + 8-wide fold_r8_tail!
static int emit_avx2_flow(Assembler *a, const Flow *f, const uint32_t *ops, size_t count,
                          const uint8_t *lane_ymm, uint8_t elem_ymm, int has_keep) {
    if (elem_ymm != 0) vmovdqa(a, elem_ymm, 0);
    size_t skip_all = 0;
    int seen_keep = 0;
    size_t last_op = (size_t)-1;
    size_t emit_end = count - 3;
    for (size_t i = 0; i < emit_end; ++i) {
        if (f->fused_cmp[i] || f->fused_lit[i] || f->dead_op[i]) continue;
        uint32_t w = ops[i];
        uint8_t op = (uint8_t)(w & 255u), x = (uint8_t)(w >> 8), y = (uint8_t)(w >> 16);
        if (op == LITERAL) {
            vbcast_imm32(a, 0, w >> 8);
        } else if (op == KEEP) {
            if (x >= FIRST && x < 128 && f->fused_cmp[x - FIRST]) {
                emit_avx_cmp(a, f, ops, lane_ymm, elem_ymm, ops[x - FIRST], last_op, 4, 1); // ymm4 = mask
            } else {
                int ix = 0; uint32_t vx = 0;
                uint8_t rx = avx_src_reg(f, ops, lane_ymm, elem_ymm, x, last_op, &ix, &vx);
                if (ix) { vbcast_imm32(a, 4, vx); rx = 4; }
                vex3_rr(a, 1, 0, 1, 1, 1, 1, 1, 0xef); // vpxor ymm1, ymm1, ymm1 (0)
                vex3_rr(a, 1, 0, rx, 1, 1, 4, 1, 0x76); // vpcmpeqd ymm4, rx, 0
                vex3_rr(a, 1, 0, 1, 1, 1, 1, 1, 0x76); // vpcmpeqd ymm1, all-1s
                vex3_rr(a, 1, 0, 4, 1, 1, 4, 1, 0xef); // vpxor ymm4, ymm4, all-1s
            }
            vex3_rr(a, 1, 0, 0, 1, 0, 11, 4, 0x50); // vmovmskps r11d, ymm4
            byte(a, 0x45); byte(a, 0x85); byte(a, 0xdb); // test r11d, r11d
            byte(a, 0x0f); byte(a, 0x84); skip_all = a->len; word(a, 0); // jz skip_all
            seen_keep = 1;
            continue; // KEEP does not change ymm0 / last_op
        } else if (op == SELECT && f->select_const[i]) {
            uint8_t live = (f->select_const[i] == 1) ? x : y;
            int il = 0; uint32_t vl = 0;
            uint8_t rl = avx_src_reg(f, ops, lane_ymm, elem_ymm, live, last_op, &il, &vl);
            if (il) vbcast_imm32(a, 0, vl);
            else vmovdqa(a, 0, rl);
        } else if (op == SELECT) {
            uint8_t flag = (uint8_t)(w >> 24);
            // Fast 1-instruction vpminsd / vpmaxsd for cap (y > C ? C : y) and low (y < C ? C : y)!
            int done_minmax = 0;
            if (flag >= FIRST && flag < 128 && f->fused_cmp[flag - FIRST]) {
                uint32_t cw = ops[flag - FIRST];
                unsigned cop = cw & 255u;
                uint8_t cx = (uint8_t)(cw >> 8), cy = (uint8_t)(cw >> 16);
                if (cx == y && cy == x && (cop == 18 || cop == 19 || cop == 16 || cop == 17)) {
                    int ix = 0, iy = 0; uint32_t vx = 0, vy = 0;
                    uint8_t rx = avx_src_reg(f, ops, lane_ymm, elem_ymm, x, last_op, &ix, &vx);
                    uint8_t ry = avx_src_reg(f, ops, lane_ymm, elem_ymm, y, last_op, &iy, &vy);
                    if (ix) { vbcast_imm32(a, 1, vx); rx = 1; }
                    if (iy) { vbcast_imm32(a, 2, vy); ry = 2; }
                    uint8_t mm_op = (cop == 18 || cop == 19) ? 0x39 : 0x3d; // vpminsd / vpmaxsd
                    vex3_rr(a, 2, 0, ry, 1, 1, 0, rx, mm_op);
                    done_minmax = 1;
                }
            }
            if (!done_minmax) {
                if (flag >= FIRST && flag < 128 && f->fused_cmp[flag - FIRST]) {
                    emit_avx_cmp(a, f, ops, lane_ymm, elem_ymm, ops[flag - FIRST], last_op, 2, 1); // ymm2 = mask
                } else {
                    int ifl = 0; uint32_t vfl = 0;
                    uint8_t rfl = avx_src_reg(f, ops, lane_ymm, elem_ymm, flag, last_op, &ifl, &vfl);
                    if (ifl) { vbcast_imm32(a, 2, vfl); rfl = 2; }
                    vex3_rr(a, 1, 0, 1, 1, 1, 1, 1, 0xef);
                    vex3_rr(a, 1, 0, rfl, 1, 1, 2, 1, 0x76);
                    vex3_rr(a, 1, 0, 1, 1, 1, 1, 1, 0x76);
                    vex3_rr(a, 1, 0, 2, 1, 1, 2, 1, 0xef);
                }
                int ix = 0, iy = 0; uint32_t vx = 0, vy = 0;
                uint8_t rx = avx_src_reg(f, ops, lane_ymm, elem_ymm, x, last_op, &ix, &vx);
                uint8_t ry = avx_src_reg(f, ops, lane_ymm, elem_ymm, y, last_op, &iy, &vy);
                if (iy && ry == 0) { vbcast_imm32(a, 1, vy); ry = 1; }
                if (ix) {
                    uint8_t tx = (ry == 1) ? 0 : 1;
                    vbcast_imm32(a, tx, vx); rx = tx;
                }
                // vpblendvb ymm0, ry (no), rx (yes), ymm2 (mask)
                vex3_rr(a, 3, 0, ry, 1, 1, 0, rx, 0x4c); byte(a, 2 << 4);
            }
        } else if (op == 4 || op == 5) {
            int ix = 0; uint32_t vx = 0;
            uint8_t rx = avx_src_reg(f, ops, lane_ymm, elem_ymm, x, last_op, &ix, &vx);
            if (ix) vbcast_imm32(a, 0, vx);
            else vmovdqa(a, 0, rx);
            if (seen_keep) {
                // Zero out skipped lanes so they never trigger a false negative-dividend exit!
                vex3_rr(a, 1, 0, 0, 1, 1, 0, 4, 0xdb); // vpand ymm0, ymm0, ymm4
            }
            if (!(x >= 128 || (x < SLOTS && f->lo[x] >= 0))) {
                vex3_rr(a, 1, 0, 0, 1, 0, 9, 0, 0x50); // vmovmskps r9d, ymm0
                byte(a, 0x45); byte(a, 0x85); byte(a, 0xc9); // test r9d, r9d
                exit_if(a, 0x85); // jnz exit (some lane negative!)
            }
            uint32_t d = (uint32_t)(y - 128u);
            if (d == 1u) {
                if (op == 4) vex3_rr(a, 1, 0, 0, 1, 1, 0, 0, 0xef); // vpxor ymm0, ymm0, ymm0
            } else if ((d & (d - 1u)) == 0u) {
                if (op == 4) {
                    vbcast_imm32(a, 1, d - 1u);
                    vex3_rr(a, 1, 0, 0, 1, 1, 0, 1, 0xdb); // vpand
                } else {
                    uint8_t sh = 0; while ((1u << sh) < d) ++sh;
                    vex3_rr(a, 1, 0, 0, 1, 1, 2, 0, 0x72); byte(a, sh); // vpsrld ymm0, ymm0, sh
                }
            } else {
                unsigned L = 0;
                while ((1u << (L + 1u)) < d) ++L;
                uint32_t M = (uint32_t)(((1ULL << (32u + L)) + d - 1u) / d);
                if (op == 4) vstore_rsp(a, 64, 0); // save orig ymm0 to [rsp+64]
                vbcast_imm32(a, 1, M);
                // Even lanes -> ymm2: vpmuludq ymm2, ymm0, ymm1; vpsrlq ymm2, ymm2, 32+L
                vex3_rr(a, 1, 0, 0, 1, 1, 2, 1, 0xf4); // vpmuludq ymm2, ymm0, ymm1
                vex3_rr(a, 1, 0, 2, 1, 1, 2, 2, 0x73); byte(a, (uint8_t)(32u + L)); // vpsrlq ymm2, ymm2, 32+L
                // Odd lanes -> ymm0: vpsrlq ymm0, ymm0, 32; vpmuludq ymm0, ymm0, ymm1; vpsrlq ymm0, ymm0, L
                vex3_rr(a, 1, 0, 0, 1, 1, 2, 0, 0x73); byte(a, 32); // vpsrlq ymm0, ymm0, 32
                vex3_rr(a, 1, 0, 0, 1, 1, 0, 1, 0xf4); // vpmuludq ymm0, ymm0, ymm1
                if (L > 0) { vex3_rr(a, 1, 0, 0, 1, 1, 2, 0, 0x73); byte(a, (uint8_t)L); } // vpsrlq ymm0, ymm0, L
                // Combine even (ymm2) + odd (ymm0) via vpblendd ymm0, ymm2, ymm0, 0xAA!
                vex3_rr(a, 3, 0, 2, 1, 1, 0, 0, 0x02); byte(a, 0xaa);
                if (op == 4) {
                    vbcast_imm32(a, 1, d);
                    vex3_rr(a, 2, 0, 0, 1, 1, 0, 1, 0x40); // vpmulld ymm0, ymm0, d
                    vload_rsp(a, 2, 64); // reload orig into ymm2
                    vex3_rr(a, 1, 0, 2, 1, 1, 0, 0, 0xfa); // vpsubd ymm0, ymm2, ymm0
                }
            }
        } else if (op == 6 || op == 7) {
            int ix = 0; uint32_t vx = 0;
            uint8_t rx = avx_src_reg(f, ops, lane_ymm, elem_ymm, x, last_op, &ix, &vx);
            if (ix) { vbcast_imm32(a, 0, vx); rx = 0; }
            uint8_t sh = (uint8_t)((y - 128u) & 31u);
            vex3_rr(a, 1, 0, 0, 1, 1, op == 6 ? 6 : 4, rx, 0x72); byte(a, sh); // vpslld / vpsrad ymm0, rx, sh
        } else if (op == 10 && y == 128u) {
            int ix = 0; uint32_t vx = 0;
            uint8_t rx = avx_src_reg(f, ops, lane_ymm, elem_ymm, x, last_op, &ix, &vx);
            if (ix) vbcast_imm32(a, 0, vx);
            else vmovdqa(a, 0, rx);
        } else if (op == 0 || op == 1 || op == 2 || op == 9 || op == 10 || op == 11) {
            int ix = 0, iy = 0; uint32_t vx = 0, vy = 0;
            uint8_t rx = avx_src_reg(f, ops, lane_ymm, elem_ymm, x, last_op, &ix, &vx);
            uint8_t ry = avx_src_reg(f, ops, lane_ymm, elem_ymm, y, last_op, &iy, &vy);
            // Fast x * 3 -> (x << 1) + x (vpaddd + vpaddd: 2x 1-cycle vs 1x 3-cycle vpmulld!)
            if (op == 2 && iy && vy == 3u) {
                if (ix) { vbcast_imm32(a, 0, vx); rx = 0; }
                vex3_rr(a, 1, 0, rx, 1, 1, 1, rx, 0xfe); // vpaddd ymm1, rx, rx (2x)
                vex3_rr(a, 1, 0, rx, 1, 1, 0, 1, 0xfe);  // vpaddd ymm0, rx, ymm1 (3x)
            } else {
                if (ix) { vbcast_imm32(a, 1, vx); rx = 1; }
                if (iy) { uint8_t ty = (rx == 1) ? 2 : 1; vbcast_imm32(a, ty, vy); ry = ty; }
                if (op == 0) vex3_rr(a, 1, 0, rx, 1, 1, 0, ry, 0xfe);
                else if (op == 1) vex3_rr(a, 1, 0, rx, 1, 1, 0, ry, 0xfa);
                else if (op == 2) vex3_rr(a, 2, 0, rx, 1, 1, 0, ry, 0x40);
                else if (op == 9) vex3_rr(a, 1, 0, rx, 1, 1, 0, ry, 0xdb);
                else if (op == 10) vex3_rr(a, 1, 0, rx, 1, 1, 0, ry, 0xeb);
                else vex3_rr(a, 1, 0, rx, 1, 1, 0, ry, 0xef);
            }
        } else if (op >= 12 && op <= 19) {
            emit_avx_cmp(a, f, ops, lane_ymm, elem_ymm, w, last_op, 0, 1);
            vex3_rr(a, 1, 0, 0, 1, 1, 2, 0, 0x72); byte(a, 31); // vpsrld ymm0, ymm0, 31 (0 or 1)
        } else {
            return 0;
        }
        last_op = i;
        if (f->slot[FIRST + i]) {
            uint8_t dst_y = (uint8_t)(11 + (f->slot[FIRST + i] - FIRST));
            vmovdqa(a, dst_y, 0);
        }
    }
    // Fold 8 results in ymm0 into r8d using `acc = acc * c + x`!
    uint32_t c = f->fold_r8_c;
    uint32_t c8 = 1u;
    for (int k = 0; k < 8; ++k) c8 *= c;
    size_t partial_j = 0, done_fold_j = 0;
    if (has_keep) {
        byte(a, 0x41); byte(a, 0x81); byte(a, 0xfb); word(a, 0xffu); // cmp r11d, 0xff
        byte(a, 0x0f); byte(a, 0x85); partial_j = a->len; word(a, 0); // jne partial_fold
    }
    // Full 8-lane AVX2 fold: r8d = r8d * c^8 + dot(ymm0, ymm3)
    vex3_rr(a, 2, 0, 0, 1, 1, 0, 3, 0x40); // vpmulld ymm0, ymm0, ymm3
    vex3_rr(a, 3, 0, 0, 1, 1, 0, 1, 0x39); byte(a, 1); // vextracti128 xmm1, ymm0, 1
    vex3_rr(a, 1, 0, 0, 0, 1, 0, 1, 0xfe); // vpaddd xmm0, xmm0, xmm1
    vex3_rr(a, 1, 0, 0, 0, 1, 1, 0, 0x70); byte(a, 0xee); // vpshufd xmm1, xmm0, 0xEE
    vex3_rr(a, 1, 0, 0, 0, 1, 0, 1, 0xfe); // vpaddd xmm0, xmm0, xmm1
    vex3_rr(a, 1, 0, 0, 0, 1, 1, 0, 0x70); byte(a, 0x55); // vpshufd xmm1, xmm0, 0x55
    vex3_rr(a, 1, 0, 0, 0, 1, 0, 1, 0xfe); // vpaddd xmm0, xmm0, xmm1
    vex3_rr(a, 1, 0, 0, 0, 1, 0, 0, 0x7e); // vmovd eax, xmm0
    byte(a, 0x45); byte(a, 0x69); byte(a, 0xc0); word(a, c8); // imul r8d, r8d, c^8
    byte(a, 0x41); byte(a, 0x01); byte(a, 0xc0); // add r8d, eax
    if (has_keep) {
        byte(a, 0x83); byte(a, 0xc1); byte(a, 8); // add ecx, 8
        byte(a, 0xe9); done_fold_j = a->len; word(a, 0); // jmp done_fold
        // partial_fold:
        if (!patch_rel32(a, partial_j, a->len)) return 0;
        vstore_rsp(a, 64, 0); // vmovdqu [rsp+64], ymm0
        size_t bit_loop = a->len;
        byte(a, 0x41); byte(a, 0x0f); byte(a, 0xbc); byte(a, 0xc3); // bsf eax, r11d
        if (c <= 127u) { byte(a, 0x45); byte(a, 0x6b); byte(a, 0xc0); byte(a, (uint8_t)c); }
        else { byte(a, 0x45); byte(a, 0x69); byte(a, 0xc0); word(a, c); }
        byte(a, 0x44); byte(a, 0x03); byte(a, 0x44); byte(a, 0x84); byte(a, 0x40); // add r8d, [rsp+rax*4+64]
        byte(a, 0xff); byte(a, 0xc1); // inc ecx
        byte(a, 0x45); byte(a, 0x8d); byte(a, 0x4b); byte(a, 0xff); // lea r9d, [r11-1]
        byte(a, 0x45); byte(a, 0x21); byte(a, 0xcb); // and r11d, r9d
        byte(a, 0x0f); byte(a, 0x85); word(a, (uint32_t)(bit_loop - (a->len + 4))); // jnz bit_loop
        if (!patch_rel32(a, done_fold_j, a->len)) return 0;
    }
    if (skip_all) {
        if (!patch_rel32(a, skip_all, a->len)) return 0;
    }
    return !a->overflow;
}

static void *build_nested_impl(const uint32_t *ops, size_t count, int allow_avx2) {
    if (count < 4 || count > MAX_NESTED_OPS) return NULL;
    uint32_t h0 = ops[0], h1 = ops[1];
    size_t outer_n = h0 & 255u;
    size_t inner_n = (h0 >> 8) & 255u;
    uint8_t arg_src = (uint8_t)((h0 >> 16) & 255u);
    size_t call_at = (h0 >> 24) & 255u;
    uint8_t arg_lane = (uint8_t)(h1 & 255u);
    uint8_t init_src = (uint8_t)((h1 >> 8) & 255u);
    if ((h1 >> 16) != 0) return NULL;
    if (outer_n == 0 || outer_n > 7 || inner_n == 0 || inner_n > MAX_FLOW) return NULL;
    if (2 + outer_n + inner_n != count || call_at > outer_n) return NULL;
    if (arg_lane != 0 && (arg_lane < 3 || arg_lane > 10)) return NULL;
    if (init_src != 0 && init_src != 1 && !(init_src >= 3 && init_src <= 10) && init_src < 128) return NULL;
    const uint32_t *outer_ops = ops + 2;
    const uint32_t *inner_ops = ops + 2 + outer_n;
    // Validate outer ops.
    unsigned outer_used = 0;
    for (size_t i = 0; i < outer_n; ++i) {
        uint32_t w = outer_ops[i];
        if (w >> 24) return NULL;
        unsigned op = w & 255u;
        if (op == 3 || op == 4 || op == 5 || op == 8 || op >= 12) return NULL;
        for (unsigned j = 8; j <= 16; j += 8) {
            uint8_t src = (uint8_t)(w >> j);
            if (src == 2 && i < call_at) return NULL;
            if (src > 5 && src < FIRST) return NULL;
            if (src < 128 && src >= FIRST + i) return NULL;
            if (src >= FIRST && src < 128) outer_used |= 1u << src;
        }
    }
    if (arg_src == 2 || (arg_src > 5 && arg_src < FIRST) ||
        (arg_src < 128 && arg_src >= FIRST + call_at)) return NULL;
    if (arg_src >= FIRST && arg_src < 128) outer_used |= 1u << arg_src;
    Flow inner_plan = {0};
    if (!valid_flow_lim(&inner_plan, inner_ops, inner_n, 21u, 1)) return NULL;

    // Analyze inner_plan register usage: pool up to 6 callee-saved regs + hoist input lanes 3..10.
    unsigned max_slot = 0;
    int uses_idx = 0, has_keep = 0;
    unsigned lane_mask = 0;
    int elem_uses = 0;
    for (size_t i = 0; i < inner_n; ++i) {
        if (inner_plan.slot[FIRST + i] > max_slot) max_slot = inner_plan.slot[FIRST + i];
        uint32_t w = inner_ops[i];
        unsigned op = w & 255u;
        if (op == KEEP) has_keep = 1;
        if (op == LITERAL) continue;
        unsigned lim_j = (op == SELECT) ? 24u : (op == KEEP ? 8u : 16u);
        for (unsigned j = 8u; j <= lim_j; j += 8u) {
            uint8_t src = (uint8_t)((w >> j) & 255u);
            if (src == 1u) uses_idx = 1;
            else if (src == 2u) elem_uses++;
            else if (src >= 3u && src <= 10u) lane_mask |= 1u << src;
        }
    }
    int pool_n = (max_slot >= FIRST) ? (int)(max_slot - FIRST + 1u) : 0;
    if (pool_n > 6) pool_n = 6;
    int kept_ecx_pre = (!uses_idx && has_keep);
    uint8_t ecx_lane_pre = (!uses_idx && !has_keep && arg_lane != 0) ? arg_lane : 0;
    // Assign unused g_pool_reg[pool_n..5] to hot input lanes (arg_lane first, then remaining 3..10).
    uint8_t lane_reg_map[11] = {0};
    int hoist_n = 0;
    uint8_t hoist_lanes[6] = {0};
    if (arg_lane >= 3 && arg_lane <= 10 && arg_lane != ecx_lane_pre && (lane_mask & (1u << arg_lane)) && pool_n + hoist_n < 6) {
        lane_reg_map[arg_lane] = g_pool_reg[pool_n + hoist_n];
        hoist_lanes[hoist_n++] = arg_lane;
        lane_mask &= ~(1u << arg_lane);
    }
    for (uint8_t ln = 3; ln <= 10 && pool_n + hoist_n < 6; ++ln) {
        if (ln == ecx_lane_pre) continue;
        if (lane_mask & (1u << ln)) {
            lane_reg_map[ln] = g_pool_reg[pool_n + hoist_n];
            hoist_lanes[hoist_n++] = ln;
        }
    }
    int total_regs = pool_n + hoist_n;
    int elem_in_eax = (elem_uses == 1 && !inner_plan.fused_cmp[0] && !inner_plan.fused_lit[0] &&
        (inner_ops[0] & 255u) != LITERAL && (inner_ops[0] & 255u) != KEEP &&
        ((inner_ops[0] >> 8) & 255u) == 2u);

    Flow avx_plan = {0};
    uint8_t avx_lane_ymm[11] = {0}, avx_hoist_lanes[6] = {0};
    int avx_hoist_n = 0, avx_has_keep = 0, avx_max_pool = 0;
    uint8_t avx_elem_ymm = 0;
    int use_avx2 = allow_avx2 && can_vectorize_nested(&avx_plan, inner_ops, inner_n, avx_lane_ymm, avx_hoist_lanes, &avx_hoist_n, &avx_has_keep, &avx_max_pool, &avx_elem_ymm);

    Assembler a = {0};
    byte(&a, 0xf3); byte(&a, 0x0f); byte(&a, 0x1e); byte(&a, 0xfa); // endbr64
    // Save callee-saved rbx, rbp, r12, r13, r14, r15 + 40-byte scratch frame (16-byte aligned).
    byte(&a, 0x53); byte(&a, 0x55);
    byte(&a, 0x41); byte(&a, 0x54); byte(&a, 0x41); byte(&a, 0x55);
    byte(&a, 0x41); byte(&a, 0x56); byte(&a, 0x41); byte(&a, 0x57);
    byte(&a, 0x48); byte(&a, 0x83); byte(&a, 0xec); byte(&a, 104); // sub rsp, 104
    // ebx = inner_len = [rdi + 16]; r15 = rsi (base of elements)
    byte(&a, 0x8b); byte(&a, 0x5f); byte(&a, 16); // mov ebx, [rdi+16]
    byte(&a, 0x85); byte(&a, 0xdb); exit_if(&a, 0x84); // test ebx,ebx; jz exit
    byte(&a, 0x81); byte(&a, 0xfb); word(&a, LANES); exit_if(&a, 0x87); // cmp ebx,LANES; ja exit
    byte(&a, 0x49); byte(&a, 0x89); byte(&a, 0xf7); // mov r15, rsi
    if (total_regs >= 2) { byte(&a, 0x89); byte(&a, 0x1c); byte(&a, 0x24); } // mov [rsp], ebx
    if (total_regs >= 6) { byte(&a, 0x4c); byte(&a, 0x89); byte(&a, 0x7c); byte(&a, 0x24); byte(&a, 8); } // mov [rsp+8], r15
    // Pre-check all inner_len elements are TAG_INT once before outer loop!
    // When AVX2 is enabled, also check if all elements are in [-2^20, 2^20] -> [rsp+28]!
    byte(&a, 0x89); byte(&a, 0xd9); // mov ecx, ebx
    if (use_avx2) { byte(&a, 0x45); byte(&a, 0x31); byte(&a, 0xc9); } // xor r9d, r9d (0 = all bounded)
    size_t chk = a.len;
    byte(&a, 0x81); byte(&a, 0x7e); byte(&a, 4); word(&a, 0xfff90000u); // cmp dword [rsi+4], 0xfff90000
    exit_if(&a, 0x85); // jne exit
    if (use_avx2) {
        byte(&a, 0x8b); byte(&a, 0x06); // mov eax, [rsi]
        byte(&a, 0x05); word(&a, 0x00100000u); // add eax, 0x100000
        byte(&a, 0x3d); word(&a, 0x00200000u); // cmp eax, 0x200000
        byte(&a, 0x41); byte(&a, 0x0f); byte(&a, 0x97); byte(&a, 0xc2); // seta r10b
        byte(&a, 0x45); byte(&a, 0x08); byte(&a, 0xd1); // or r9b, r10b
    }
    byte(&a, 0x48); byte(&a, 0x83); byte(&a, 0xc6); byte(&a, 8); // add rsi, 8
    byte(&a, 0xff); byte(&a, 0xc9); // dec ecx
    byte(&a, 0x0f); byte(&a, 0x85); word(&a, (uint32_t)(chk - (a.len + 4))); // jnz chk
    if (use_avx2) {
        byte(&a, 0x44); byte(&a, 0x89); byte(&a, 0x4c); byte(&a, 0x24); byte(&a, 28); // mov [rsp+28], r9d
        // Store pow_c[8] = [c^7, c^6, ..., c, 1] at [rsp+32..63] and load into ymm3!
        uint32_t pw[8]; uint32_t cur = 1u;
        for (int k = 7; k >= 0; --k) { pw[k] = cur; cur *= avx_plan.fold_r8_c; }
        for (int k = 0; k < 8; ++k) {
            byte(&a, 0xc7); byte(&a, 0x44); byte(&a, 0x24); byte(&a, (uint8_t)(32 + k * 4)); word(&a, pw[k]);
        }
        vload_rsp(&a, 3, 32); // vmovdqu ymm3, [rsp+32]
    }
    // Outer state: r12d = [rdi] (out), r13d = [rdi+8] (turn), r14d = edx (turns)
    byte(&a, 0x44); byte(&a, 0x8b); byte(&a, 0x27); // mov r12d, [rdi]
    byte(&a, 0x44); byte(&a, 0x8b); byte(&a, 0x6f); byte(&a, 8); // mov r13d, [rdi+8]
    byte(&a, 0x41); byte(&a, 0x89); byte(&a, 0xd6); // mov r14d, edx
    // Outer loop body
    size_t outer_body = a.len;
    for (size_t i = 0; i < call_at; ++i) {
        uint8_t x = (uint8_t)(outer_ops[i] >> 8), y = (uint8_t)(outer_ops[i] >> 16);
        if (!i || x != FIRST + i - 1) { if (!load_outer(&a, x, 0)) return NULL; }
        unsigned op = outer_ops[i] & 255u;
        if (!binary_outer(&a, op, y, op <= 2 && truncates(outer_ops, outer_n, i), x > 128 || y > 128)) return NULL;
        if (outer_used & (1u << (FIRST + i))) {
            byte(&a, 0x89); byte(&a, 0x87); word(&a, (13u + FIRST + (uint32_t)i) * 8u);
        }
    }
    // Load arg into eax
    if (!call_at || arg_src != FIRST + call_at - 1) {
        if (!load_outer(&a, arg_src, 0)) return NULL;
    }
    if (arg_lane != 0) {
        byte(&a, 0x89); byte(&a, 0x87); word(&a, arg_lane * 8u); // mov [rdi + arg_lane*8], eax
    }
    // Initialize inner acc r8d
    if (init_src == 0) {
        byte(&a, 0x45); byte(&a, 0x31); byte(&a, 0xc0); // xor r8d, r8d
    } else if (init_src == 1) {
        byte(&a, 0x41); byte(&a, 0x89); byte(&a, 0xc0); // mov r8d, eax
    } else if (init_src >= 128) {
        byte(&a, 0x41); byte(&a, 0xb8); word(&a, init_src - 128u); // mov r8d, imm
    } else {
        byte(&a, 0x44); byte(&a, 0x8b); byte(&a, 0x87); word(&a, init_src * 8u); // mov r8d, [rdi+off]
    }
    // Inner loop setup: rsi = base, edx = inner_len
    if (total_regs >= 6) { byte(&a, 0x48); byte(&a, 0x8b); byte(&a, 0x74); byte(&a, 0x24); byte(&a, 8); } // mov rsi, [rsp+8]
    else { byte(&a, 0x4c); byte(&a, 0x89); byte(&a, 0xfe); } // mov rsi, r15
    if (total_regs >= 2) { byte(&a, 0x8b); byte(&a, 0x14); byte(&a, 0x24); } // mov edx, [rsp]
    else { byte(&a, 0x89); byte(&a, 0xda); } // mov edx, ebx
    if (inner_n == 2 && arg_lane >= 3 &&
        inner_ops[0] == (11u | (2u << 8) | ((uint32_t)arg_lane << 16)) &&
        inner_ops[1] == (0u | (0u << 8) | (11u << 16))) {
        // Ultra-fast 4x-unrolled `acc += a[i] ^ s` (r9d = s, r8d = acc)
        byte(&a, 0x44); byte(&a, 0x8b); byte(&a, 0x8f); word(&a, (uint32_t)arg_lane * 8u); // mov r9d, [rdi+arg_lane*8]
        byte(&a, 0x83); byte(&a, 0xfa); byte(&a, 4); // cmp edx, 4
        byte(&a, 0x0f); byte(&a, 0x82); size_t j_tail = a.len; word(&a, 0); // jb tail
        size_t u4 = a.len;
        for (int k = 0; k < 4; ++k) {
            byte(&a, 0x8b); byte(&a, 0x46); byte(&a, (uint8_t)(k * 8)); // mov eax, [rsi + k*8]
            byte(&a, 0x44); byte(&a, 0x31); byte(&a, 0xc8); // xor eax, r9d
            byte(&a, 0x41); byte(&a, 0x01); byte(&a, 0xc0); // add r8d, eax
            exit_if(&a, 0x80); // jo exit
        }
        byte(&a, 0x48); byte(&a, 0x83); byte(&a, 0xc6); byte(&a, 32); // add rsi, 32
        byte(&a, 0x83); byte(&a, 0xea); byte(&a, 4); // sub edx, 4
        byte(&a, 0x83); byte(&a, 0xfa); byte(&a, 4); // cmp edx, 4
        byte(&a, 0x0f); byte(&a, 0x83); word(&a, (uint32_t)(u4 - (a.len + 4))); // jae u4
        if (!patch_rel32(&a, j_tail, a.len)) return NULL;
        byte(&a, 0x85); byte(&a, 0xd2); // test edx, edx
        byte(&a, 0x0f); byte(&a, 0x84); size_t j_done = a.len; word(&a, 0); // jz done
        size_t u1 = a.len;
        byte(&a, 0x8b); byte(&a, 0x06); // mov eax, [rsi]
        byte(&a, 0x44); byte(&a, 0x31); byte(&a, 0xc8); // xor eax, r9d
        byte(&a, 0x41); byte(&a, 0x01); byte(&a, 0xc0); // add r8d, eax
        exit_if(&a, 0x80); // jo exit
        byte(&a, 0x48); byte(&a, 0x83); byte(&a, 0xc6); byte(&a, 8); // add rsi, 8
        byte(&a, 0xff); byte(&a, 0xca); // dec edx
        byte(&a, 0x0f); byte(&a, 0x85); word(&a, (uint32_t)(u1 - (a.len + 4))); // jnz u1
        if (!patch_rel32(&a, j_done, a.len)) return NULL;
    } else {
        if (total_regs >= 3) { byte(&a, 0x44); byte(&a, 0x89); byte(&a, 0x64); byte(&a, 0x24); byte(&a, 16); } // mov [rsp+16], r12d
        if (total_regs >= 4) { byte(&a, 0x44); byte(&a, 0x89); byte(&a, 0x6c); byte(&a, 0x24); byte(&a, 20); } // mov [rsp+20], r13d
        if (total_regs >= 5) { byte(&a, 0x44); byte(&a, 0x89); byte(&a, 0x74); byte(&a, 0x24); byte(&a, 24); } // mov [rsp+24], r14d
        int kept_ecx = kept_ecx_pre;
        uint8_t ecx_lane = ecx_lane_pre;
        if (uses_idx || kept_ecx) {
            byte(&a, 0x31); byte(&a, 0xc9); // xor ecx, ecx
        } else if (ecx_lane) {
            byte(&a, 0x8b); byte(&a, 0x8f); word(&a, ecx_lane * 8u); // mov ecx, [rdi + arg_lane*8]
        }
        // Hoist inner input lanes 3..10 into free callee-saved GPRs once per outer turn!
        for (int h = 0; h < hoist_n; ++h) {
            uint8_t ln = hoist_lanes[h];
            uint8_t r = lane_reg_map[ln];
            if (r >= 8) byte(&a, 0x44);
            byte(&a, 0x8b); byte(&a, (uint8_t)(0x87 | ((r & 7) << 3))); word(&a, ln * 8u);
        }
        if (use_avx2) {
            size_t to_scalar[10]; int n_to_s = 0;
            byte(&a, 0x83); byte(&a, 0x7c); byte(&a, 0x24); byte(&a, 28); byte(&a, 0); // cmp dword [rsp+28], 0
            byte(&a, 0x0f); byte(&a, 0x85); to_scalar[n_to_s++] = a.len; word(&a, 0);
            byte(&a, 0x83); byte(&a, 0xfa); byte(&a, 8); // cmp edx, 8
            byte(&a, 0x0f); byte(&a, 0x82); to_scalar[n_to_s++] = a.len; word(&a, 0);
            // Broadcast all hoisted input lanes into ymm5..ymm10 and verify each is in [-2^20, 2^20].
            for (int h = 0; h < avx_hoist_n; ++h) {
                uint8_t ln = avx_hoist_lanes[h];
                byte(&a, 0x8b); byte(&a, 0x87); word(&a, ln * 8u); // mov eax, [rdi + ln*8]
                vbcast_gpr(&a, avx_lane_ymm[ln], 0); // vpbroadcastd ymm_ln, eax
                byte(&a, 0x05); word(&a, 0x00100000u); // add eax, 0x100000
                byte(&a, 0x3d); word(&a, 0x00200000u); // cmp eax, 0x200000
                byte(&a, 0x0f); byte(&a, 0x87); to_scalar[n_to_s++] = a.len; word(&a, 0); // ja scalar
            }
            size_t avx_loop = a.len;
            // Load 8 NaN-boxed int32 elements from [rsi..rsi+64] into ymm0!
            // vmovdqu ymm0, [rsi] (F3 0F 6F 06)
            byte(&a, 0xc5); byte(&a, 0xfe); byte(&a, 0x6f); byte(&a, 0x06);
            // vmovdqu ymm1, [rsi+32] (F3 0F 6F 4E 20)
            byte(&a, 0xc5); byte(&a, 0xfe); byte(&a, 0x6f); byte(&a, 0x4e); byte(&a, 32);
            // vshufps ymm0, ymm0, ymm1, 0x88
            vex3_rr(&a, 1, 0, 0, 1, 0, 0, 1, 0xc6); byte(&a, 0x88);
            // vpermq ymm0, ymm0, 0xD8
            vex3_rr(&a, 3, 1, 0, 1, 1, 0, 0, 0x00); byte(&a, 0xd8);
            if (!emit_avx2_flow(&a, &avx_plan, inner_ops, inner_n, avx_lane_ymm, avx_elem_ymm, avx_has_keep)) return NULL;
            byte(&a, 0x48); byte(&a, 0x83); byte(&a, 0xc6); byte(&a, 64); // add rsi, 64
            byte(&a, 0x83); byte(&a, 0xea); byte(&a, 8); // sub edx, 8
            byte(&a, 0x83); byte(&a, 0xfa); byte(&a, 8); // cmp edx, 8
            byte(&a, 0x0f); byte(&a, 0x83); word(&a, (uint32_t)(avx_loop - (a.len + 4))); // jae avx_loop
            for (int k = 0; k < n_to_s; ++k) {
                if (!patch_rel32(&a, to_scalar[k], a.len)) return NULL;
            }
            // If edx == 0 (multiple of 8), skip scalar tail!
            byte(&a, 0x85); byte(&a, 0xd2); // test edx, edx
            byte(&a, 0x0f); byte(&a, 0x84); // jz after_scalar (patched below)
        }
        size_t skip_scalar_j = use_avx2 ? a.len : 0;
        if (use_avx2) word(&a, 0);
        size_t inner_body = a.len;
        if (elem_in_eax) {
            byte(&a, 0x8b); byte(&a, 0x06); // mov eax, [rsi] (directly into eax!)
        } else {
            byte(&a, 0x44); byte(&a, 0x8b); byte(&a, 0x16); // mov r10d, [rsi] (pre-checked TAG_INT!)
        }
        a.reg_pool = pool_n;
        a.kept_in_ecx = kept_ecx;
        a.ecx_lane = ecx_lane;
        a.elem_in_eax = elem_in_eax;
        memcpy(a.lane_reg, lane_reg_map, sizeof a.lane_reg);
        int ok_f = emit_flow(&a, &inner_plan, inner_ops, inner_n, FOLD);
        a.reg_pool = 0;
        a.kept_in_ecx = 0;
        a.ecx_lane = 0;
        a.elem_in_eax = 0;
        memset(a.lane_reg, 0, sizeof a.lane_reg);
        if (!ok_f) return NULL;
        byte(&a, 0x48); byte(&a, 0x83); byte(&a, 0xc6); byte(&a, 8); // add rsi, 8
        if (uses_idx) { byte(&a, 0xff); byte(&a, 0xc1); } // inc ecx
        byte(&a, 0xff); byte(&a, 0xca); // dec edx
        byte(&a, 0x0f); byte(&a, 0x85); word(&a, (uint32_t)(inner_body - (a.len + 4))); // jnz inner_body
        if (use_avx2 && !patch_rel32(&a, skip_scalar_j, a.len)) return NULL;
        if (kept_ecx) { byte(&a, 0x01); byte(&a, 0x8f); word(&a, 31u * 8u); } // add [rdi + 31*8], ecx
        if (total_regs >= 3) { byte(&a, 0x44); byte(&a, 0x8b); byte(&a, 0x64); byte(&a, 0x24); byte(&a, 16); } // mov r12d, [rsp+16]
        if (total_regs >= 4) { byte(&a, 0x44); byte(&a, 0x8b); byte(&a, 0x6c); byte(&a, 0x24); byte(&a, 20); } // mov r13d, [rsp+20]
        if (total_regs >= 5) { byte(&a, 0x44); byte(&a, 0x8b); byte(&a, 0x74); byte(&a, 0x24); byte(&a, 24); } // mov r14d, [rsp+24]
    }
    // Inner result r8d -> r10d (src 2 for outer post-call ops)
    byte(&a, 0x45); byte(&a, 0x89); byte(&a, 0xc2); // mov r10d, r8d
    for (size_t i = call_at; i < outer_n; ++i) {
        uint8_t x = (uint8_t)(outer_ops[i] >> 8), y = (uint8_t)(outer_ops[i] >> 16);
        if (i == call_at || x != FIRST + i - 1) { if (!load_outer(&a, x, 0)) return NULL; }
        unsigned op = outer_ops[i] & 255u;
        if (!binary_outer(&a, op, y, op <= 2 && truncates(outer_ops, outer_n, i), x > 128 || y > 128)) return NULL;
        if (outer_used & (1u << (FIRST + i))) {
            byte(&a, 0x89); byte(&a, 0x87); word(&a, (13u + FIRST + (uint32_t)i) * 8u);
        }
    }
    byte(&a, 0x41); byte(&a, 0x89); byte(&a, 0xc4); // mov r12d, eax
    byte(&a, 0x41); byte(&a, 0xff); byte(&a, 0xc5); // inc r13d
    byte(&a, 0x41); byte(&a, 0xff); byte(&a, 0xce); // dec r14d
    byte(&a, 0x0f); byte(&a, 0x85); word(&a, (uint32_t)(outer_body - (a.len + 4))); // jnz outer_body
    // Store outer acc and turn back
    byte(&a, 0x44); byte(&a, 0x89); byte(&a, 0x27); // mov [rdi], r12d
    byte(&a, 0x44); byte(&a, 0x89); byte(&a, 0x6f); byte(&a, 8); // mov [rdi+8], r13d
    // Epilogue ok
    if (use_avx2) { byte(&a, 0xc5); byte(&a, 0xf8); byte(&a, 0x77); } // vzeroupper
    byte(&a, 0x48); byte(&a, 0x83); byte(&a, 0xc4); byte(&a, 104); // add rsp, 104
    byte(&a, 0x41); byte(&a, 0x5f); byte(&a, 0x41); byte(&a, 0x5e);
    byte(&a, 0x41); byte(&a, 0x5d); byte(&a, 0x41); byte(&a, 0x5c);
    byte(&a, 0x5d); byte(&a, 0x5b);
    byte(&a, 0xb8); word(&a, 1); byte(&a, 0xc3);
    if (a.overflow || a.len >= PAGE - 24) return NULL;
    for (size_t i = 0; i < a.count; ++i) {
        if (!patch_rel32(&a, a.exits[i], a.len)) return NULL;
    }
    // Epilogue exit
    if (use_avx2) { byte(&a, 0xc5); byte(&a, 0xf8); byte(&a, 0x77); } // vzeroupper
    byte(&a, 0x48); byte(&a, 0x83); byte(&a, 0xc4); byte(&a, 104); // add rsp, 104
    byte(&a, 0x41); byte(&a, 0x5f); byte(&a, 0x41); byte(&a, 0x5e);
    byte(&a, 0x41); byte(&a, 0x5d); byte(&a, 0x41); byte(&a, 0x5c);
    byte(&a, 0x5d); byte(&a, 0x5b);
    byte(&a, 0x31); byte(&a, 0xc0); byte(&a, 0xc3);
    if (a.overflow) return NULL;
    void *p = mmap(NULL, PAGE, PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (p == MAP_FAILED) return NULL;
    if (!p) { munmap(p, PAGE); return NULL; }
    memcpy(p, a.bytes, a.len);
    if (mprotect(p, PAGE, PROT_READ | PROT_EXEC)) {
        munmap(p, PAGE);
        return NULL;
    }
    return p;
}

static void *build_nested(const uint32_t *ops, size_t count) {
    void *p = build_nested_impl(ops, count, 1);
    return p ? p : build_nested_impl(ops, count, 0);
}

void *bb_kernel_build(const uint32_t *ops, size_t count, uint32_t mode) {
    if (mode == NESTED) return (ops && bb_kernel_supported()) ? build_nested(ops, count) : NULL;
    int flow = mode == FOLD || mode == TRANSFORM;
    if (!ops || !count || count > (flow ? MAX_FLOW : MAX_OPS) ||
        (!flow && mode > 2) || !bb_kernel_supported()) return NULL;
    Flow plan = {0};
    if (flow && !valid_flow(&plan,ops,count,mode)) return NULL;
    int lane = flow;
    unsigned used = 0;
    for (size_t i = 0; !flow && i < count; ++i) {
        if (ops[i] >> 24) return NULL;
        // Exact integer scale in a factored sum. This is not a JS
        // multiply: zero has no sign, but overflow still bails out.
        if ((ops[i] & 255) == 3 &&
            (i + 1 == count || (ops[i + 1] & 65535) != ((FIRST + i) << 8))) return NULL;
        if ((ops[i] & 255) >= 12 && (mode != 2 || i + 1 != count)) return NULL;
        for (unsigned j = 8; j <= 16; j += 8) {
            uint8_t src = ops[i] >> j;
            if (src < 128 && src >= FIRST + i) return NULL;
            if (src == 2) lane = 1;
            if (src >= FIRST && src < 128) used |= 1u << src;
        }
    }
    Assembler a = {0};
    // SysV AMD64: rdi packet, rsi lane base, edx trip count. Only caller-saved
    // registers. edx is a private countdown, not a JS register.
    byte(&a, 0xf3); byte(&a, 0x0f); byte(&a, 0x1e); byte(&a, 0xfa); // endbr64
    byte(&a, 0x44); byte(&a, 0x8b); byte(&a, 0x07); // mov r8d,[rdi]
    byte(&a, 0x8b); byte(&a, 0x4f); byte(&a, 8); // mov ecx,[rdi+8]
    size_t body = a.len;
    if (lane) {
        byte(&a, 0x81); byte(&a, 0x7e); byte(&a, 4); word(&a, 0xfff90000u);
        exit_if(&a, 0x85); // not a tagged int (including holes)
        byte(&a, 0x44); byte(&a, 0x8b); byte(&a, 0x16); // mov r10d,[rsi]
    }
    if (flow) {
        if (!emit_flow(&a, &plan, ops, count, mode)) return NULL;
    } else {
        for (size_t i = 0; i < count; ++i) {
            uint8_t x = ops[i] >> 8, y = ops[i] >> 16;
            if (!i || x != FIRST + i - 1) load(&a, x, 0);
            unsigned op = ops[i] & 255;
            int trunc = (op <= 2 && truncates(ops, count, i));
            if (!binary(&a, op, y, trunc, trunc, x > 128 || y > 128)) return NULL;
            if (used & (1u << (FIRST + i))) {
                byte(&a, 0x89); byte(&a, 0x87); word(&a, (FIRST + i) * 8);
            }
        }
        byte(&a, 0x41); byte(&a, 0x89); byte(&a, 0xc0); // mov r8d,eax
        if (mode == 2) { byte(&a, 0x89); byte(&a, 0x06); } // map: output low dword
    }
    byte(&a, 0x48); byte(&a, 0x83); byte(&a, 0xc6); byte(&a, 8); // add rsi,8
    byte(&a, 0xff); byte(&a, mode == 1 ? 0xc9 : 0xc1); // dec/inc ecx
    byte(&a, 0xff); byte(&a, 0xca); // dec edx
    byte(&a, 0x0f); byte(&a, 0x85); word(&a, (uint32_t)(body - (a.len + 4)));
    byte(&a, 0x44); byte(&a, 0x89); byte(&a, 0x07); // mov [rdi],r8d
    byte(&a, 0xb8); word(&a, 1); byte(&a, 0xc3);
    if (a.overflow || a.len >= PAGE - 4) return NULL;
    for (size_t i = 0; i < a.count; ++i) {
        if (!patch_rel32(&a, a.exits[i], a.len)) return NULL;
    }
    byte(&a, 0x31); byte(&a, 0xc0); byte(&a, 0xc3); // xor eax,eax; ret
    if (a.overflow) return NULL;
    // Never request write and execute together. A published page is
    // immutable and has no writable alias. Policy failure is a normal miss.
    void *p = mmap(NULL, PAGE, PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (p == MAP_FAILED) return NULL;
    if (!p) { munmap(p, PAGE); return NULL; }
    memcpy(p, a.bytes, a.len);
    if (mprotect(p, PAGE, PROT_READ | PROT_EXEC)) {
        munmap(p, PAGE);
        return NULL;
    }
    return p;
}

int32_t bb_kernel_run(void *p, uint64_t *data, size_t size, uint32_t n, uint32_t offset) {
    if (!p || !data || size != HEADER + LANES || !n || n > 256 || offset > LANES - n) return 0;
    return ((int32_t (*)(uint64_t *, uint64_t *, uint32_t))p)(data, data + HEADER + offset, n);
}

void bb_kernel_free(void *p) { if (p) munmap(p, PAGE); }
#else
int32_t bb_kernel_supported(void) { return 0; }
int32_t bb_kernel_permitted(void) { return 0; }
void *bb_kernel_build(const uint32_t *ops, size_t count, uint32_t mode) { return NULL; }
int32_t bb_kernel_run(void *p, uint64_t *data, size_t size, uint32_t n, uint32_t offset) { return 0; }
void bb_kernel_free(void *p) { }
#endif
