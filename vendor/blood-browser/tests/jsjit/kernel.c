// Standalone ABI and code generation test, including systems where an
// executable mapping is denied. No authority is added to the JS tests.
#include <assert.h>
#include <stdio.h>
#include <limits.h>
#if defined(TEST_DENY) && defined(__linux__)
#include <sys/mman.h>
static void *denied;
static int deny(void *addr, size_t n, int flags) {
    assert(n == 4096 && flags == (PROT_READ | PROT_EXEC));
    denied = addr;
    return -1;
}
#define mprotect deny
#endif
#include "../../pkg/jsjit/kernel.c"

#if defined(__linux__) && defined(__x86_64__) && !defined(BB_NO_JIT)
static int permissions(const void *p) {
    FILE *f = fopen("/proc/self/maps", "r");
    assert(f);
    unsigned long first, end;
    char line[512], perm[5];
    int flags = 0;
    while (fgets(line, sizeof line, f)) {
        if (sscanf(line,"%lx-%lx %4s",&first,&end,perm) == 3 &&
            first <= (uintptr_t)p && (uintptr_t)p < end) {
            flags = (perm[0]=='r') | ((perm[1]=='w') << 1) | ((perm[2]=='x') << 2);
            break;
        }
    }
    fclose(f);
    return flags;
}
#endif

static uint32_t op(unsigned k, unsigned x, unsigned y) {
    return k | (x << 8) | (y << 16);
}

int main(void) {
    uint64_t data[4128] = {0};
    uint32_t ops[21] = {op(0, 0, 1)};
    void *p = bb_kernel_build(ops, 1, 0);
#ifdef BB_NO_JIT
    assert(!p && !bb_kernel_supported() && !bb_kernel_permitted());
    return 0;
#else
    if (!bb_kernel_supported()) return 0;
#if defined(__linux__) && defined(__x86_64__)
#ifdef TEST_DENY
    assert(!p && denied && !permissions(denied));
    denied = NULL;
    assert(!bb_kernel_permitted() && denied && !permissions(denied));
    return 0;
#endif
    assert(bb_kernel_permitted());
    assert(p && permissions(p) == 5);
#endif
    assert(p);
    for (unsigned i = 1; i <= 256; ++i) {
        data[0] = 0;
        data[1] = 1;
        assert(bb_kernel_run(p, data, 4128, i, 0));
        assert(data[0] == i * (i+1) / 2);
    }
    assert(!bb_kernel_run(p, data, 4127, 1, 0));
    assert(!bb_kernel_run(p, data, 4128, 0, 0));
    assert(!bb_kernel_run(p, data, 4128, 257, 0));
    assert(!bb_kernel_run(p, data, 4128, 256, UINT32_MAX));
    bb_kernel_free(p);
    assert(!bb_kernel_build(ops, 0, 0));
    assert(!bb_kernel_build(ops, 21, 0));
    assert(!bb_kernel_build(ops, 1, 3));
    for (unsigned bad = 11; bad < 128; ++bad) {
        ops[0] = op(0, 0, bad);
        assert(!bb_kernel_build(ops, 1, 0));
    }
    ops[0] = op(5, 0, 1);
    assert(!bb_kernel_build(ops, 1, 0));
    // Multiple uses, captures, checked multiplication, map stores and a hole.
    ops[0] = op(0, 2, 3);
    ops[1] = op(2, 11, 131);
    ops[2] = op(1, 12, 11);
    p = bb_kernel_build(ops, 3, 2);
    assert(p);
    data[3] = 7;
    data[32] = 0xfff9000000000005ull;
    data[33] = 0xfffa000000000004ull;
    assert(!bb_kernel_run(p, data, 4128, 2, 0));
    assert((uint32_t)data[32] == 24);
    data[32] = 0xfff9000000000000ull | (uint32_t)-7;
    assert(bb_kernel_run(p, data, 4128, 1, 0) && data[32] == 0xfff9000000000000ull);
    for (int i = 0; i < 2; i++) {
        const int32_t misses[] = {INT32_MAX, INT32_MAX / 2};
        data[32] = 0xfff9000000000000ull | (uint32_t)misses[i];
        assert(!bb_kernel_run(p, data, 4128, 1, 0));
    }
    bb_kernel_free(p);
    // In contrast (-7)*0 must bail out to preserve -0.
    ops[0] = op(2, 0, 128);
    p = bb_kernel_build(ops, 1, 0);
    data[0] = (uint32_t)-7;
    assert(p && !bb_kernel_run(p, data, 4128, 1, 0));
    bb_kernel_free(p);
    // A small literal product followed by explicit int32 narrowing
    // can wrap. The corresponding untruncated operation must exit.
    ops[0] = op(2, 0, 145);
    ops[1] = op(0, 11, 1);
    ops[2] = op(10, 12, 128);
    p = bb_kernel_build(ops, 3, 0);
    data[0] = INT32_MAX;
    data[1] = 5;
    assert(p && bb_kernel_run(p, data, 4128, 1, 0));
    assert(data[0] == (uint32_t)INT32_MAX * 17u + 5u);
    bb_kernel_free(p);
    p = bb_kernel_build(ops, 2, 0);
    data[0] = INT32_MAX;
    assert(p && !bb_kernel_run(p, data, 4128, 1, 0));
    bb_kernel_free(p);
    ops[0] = op(2, 0, 3); // unbounded product is not necessarily exact
    data[3] = INT32_MAX;
    p = bb_kernel_build(ops, 3, 0);
    assert(p && !bb_kernel_run(p, data, 4128, 1, 0));
    bb_kernel_free(p);
    // A single narrowing use remains valid across independent work.
    ops[0] = op(2, 0, 149);
    ops[1] = op(9, 1, 135);
    ops[2] = op(0, 11, 12);
    ops[3] = op(10, 13, 128);
    data[0] = INT32_MAX;
    data[1] = 15;
    p = bb_kernel_build(ops, 4, 0);
    assert(p && bb_kernel_run(p, data, 4128, 1, 0));
    assert(data[0] == (uint32_t)INT32_MAX * 21u + 7);
    bb_kernel_free(p);
    ops[4] = op(0, 14, 11); // another use observes the full product
    data[0] = INT32_MAX;
    p = bb_kernel_build(ops, 5, 0);
    assert(p && !bb_kernel_run(p, data, 4128, 1, 0));
    bb_kernel_free(p);
    // A factored scale is an internal integer, never a JS result.
    ops[0] = op(3, 0, 9);
    assert(!bb_kernel_build(ops, 1, 0));
    ops[1] = op(0, 11, 10);
    p = bb_kernel_build(ops, 2, 0);
    data[9] = 7; data[10] = 2;
    assert(p && !bb_kernel_run(p, data, 4128, 1, 0));
    data[0] = 0;
    assert(bb_kernel_run(p, data, 4128, 1, 0) && data[0] == 2);
    bb_kernel_free(p);
    // Flow: reject bad operands, invalid divisors, duplicate filters
    // and a quotient not consumed by an immediate ToInt32.
    uint32_t seq[57] = {op(5,2,130)};
    assert(!bb_kernel_build(seq,1,4));
    assert(!bb_kernel_build(seq,57,4));
    seq[0] = op(4,2,128);
    assert(!bb_kernel_build(seq,1,4));
    seq[0] = op(4,2,1);
    assert(!bb_kernel_build(seq,1,4));
    seq[0] = op(20,2,1) | (11u<<24);
    assert(!bb_kernel_build(seq,1,4));
    seq[0] = seq[1] = op(22,2,0);
    assert(!bb_kernel_build(seq,3,5));
    seq[1] = op(0,11,2);
    assert(!bb_kernel_build(seq,2,5));
    // Keep x % 5 != 0, select x>7 ? x+1 : 2048, divide by 3
    // and narrow. Verify live spills across the select, plus tags.
    seq[0] = op(4,2,133);
    seq[1] = op(15,11,128);
    seq[2] = op(22,12,0);
    seq[3] = op(18,2,135);
    seq[4] = op(0,2,129);
    seq[5] = 21u | (2048u<<8);
    seq[6] = op(20,15,16) | (14u<<24);
    seq[7] = op(5,17,131);
    seq[8] = op(10,18,128);
    p = bb_kernel_build(seq,9,5);
    assert(p);
#if defined(__linux__) && defined(__x86_64__)
    assert(permissions(p)==5);
#endif
    const uint64_t tag = 0xfff9000000000000ull;
    data[0] = 0;
    for (unsigned i=0;i<513;i++) data[32+i]=tag+i;
    assert(bb_kernel_run(p,data,4128,256,0));
    assert(bb_kernel_run(p,data,4128,256,256));
    assert(bb_kernel_run(p,data,4128,1,512));
    assert(data[0]==410);
    for (unsigned i=0;i<513;i++) {
        if (i%5==0) assert(data[32+i]>>32==0);
        else assert(data[32+i]==tag+(i>7?i+1:2048)/3);
    }
    data[32]=tag+UINT32_MAX;
    assert(!bb_kernel_run(p,data,4128,1,0));
    data[32]=tag+INT32_MAX;
    assert(!bb_kernel_run(p,data,4128,1,0));
    data[32]=0;
    assert(!bb_kernel_run(p,data,4128,1,0));
    bb_kernel_free(p);
    seq[9] = op(2,0,131);
    seq[10] = op(0,20,19);
    seq[11] = op(10,21,128);
    p = bb_kernel_build(seq,12,4);
    assert(p);
    uint32_t expected = 0;
    data[31]=0;
    data[0]=0;
    for (unsigned i=0;i<256;i++) {
        data[32+i]=tag+i;
        if (i%5) expected = expected * 3u + (i>7?i+1:2048)/3;
    }
    assert(bb_kernel_run(p,data,4128,256,0) && data[0]==expected && data[31]==204);
    bb_kernel_free(p);
    // Mode 6 NESTED: AVX2 8-wide SIMD + runtime scalar fallback + elem reuse + overflow.
    {
        // Inner: keep x % 5 != 0; t = (x > 10 ? 10 : x) + lane3; y = (t / 3) | 0; acc = (acc * 3 + y) | 0
        // Outer: arg = turn & 7; out = (out * 17 + inner) | 0
        uint32_t prog[18];
        size_t n = 0;
        // outer_n=4, inner_n=12, arg_src=11, call_at=1, arg_lane=3, init_src=0
        prog[n++] = 4u | (12u << 8) | (11u << 16) | (1u << 24);
        prog[n++] = 3u | (0u << 8);
        prog[n++] = op(9, 1, 135);        // 11: turn & 7
        prog[n++] = op(2, 0, 145);        // 12: out * 17
        prog[n++] = op(0, 12, 2);         // 13: + inner
        prog[n++] = op(10, 13, 128);      // 14: | 0
        // Inner ops (12):
        prog[n++] = op(4, 2, 133);        // 11: x % 5
        prog[n++] = op(15, 11, 128);      // 12: != 0
        prog[n++] = op(22, 12, 0);        // 13: KEEP
        prog[n++] = op(18, 2, 138);       // 14: x > 10
        prog[n++] = op(20, 138, 2) | (14u << 24); // 15: min(x, 10)
        prog[n++] = op(0, 15, 3);         // 16: + arg
        prog[n++] = op(5, 16, 131);       // 17: / 3
        prog[n++] = op(10, 17, 128);      // 18: | 0
        prog[n++] = op(11, 18, 2);        // 19: ^ x (reuses elem after ymm0 clobber!)
        prog[n++] = op(2, 0, 131);        // 20: acc * 3
        prog[n++] = op(0, 20, 19);        // 21: + t
        prog[n++] = op(10, 21, 128);      // 22: | 0
        void *np = bb_kernel_build(prog, n, 6);
        assert(np);
        // Test both in-range (AVX2) and out-of-range (> 2^20, scalar fallback) across lengths 1, 7, 8, 17, 25.
        const unsigned lens[5] = { 1, 7, 8, 17, 25 };
        for (int mode_hi = 0; mode_hi < 2; ++mode_hi) {
            for (int li = 0; li < 5; ++li) {
                unsigned ilen = lens[li];
                for (unsigned i = 0; i < ilen; ++i) {
                    int32_t v = mode_hi ? (2000000 + (int32_t)(i * 13)) : (int32_t)(i * 3 + 1);
                    data[32 + i] = tag | (uint32_t)v;
                }
                data[0] = 0; data[1] = 0; data[2] = ilen; data[31] = 0;
                assert(bb_kernel_run(np, data, 4128, 10, 0));
                uint32_t exp_out = 0, exp_kept = 0;
                for (unsigned t = 0; t < 10; ++t) {
                    int32_t arg = (int32_t)(t & 7u);
                    uint32_t acc = 0;
                    for (unsigned i = 0; i < ilen; ++i) {
                        int32_t x = mode_hi ? (2000000 + (int32_t)(i * 13)) : (int32_t)(i * 3 + 1);
                        if (x % 5 == 0) continue;
                        exp_kept++;
                        int32_t m = x > 10 ? 10 : x;
                        int32_t y = ((m + arg) / 3) ^ x;
                        acc = acc * 3u + (uint32_t)y;
                    }
                    exp_out = exp_out * 17u + acc;
                }
                assert((uint32_t)data[0] == exp_out && (uint32_t)data[31] == exp_kept);
            }
        }
        // Negative dividend must exit cleanly (mode 6 returns 0 without committing outer acc).
        for (unsigned i = 0; i < 16; ++i) data[32 + i] = tag | (uint32_t)(i == 9 ? -7 : (int32_t)(i + 1));
        data[0] = 123; data[1] = 0; data[2] = 16; data[31] = 0;
        assert(!bb_kernel_run(np, data, 4128, 4, 0));
        assert((uint32_t)data[0] == 123);
        bb_kernel_free(np);
    }
    // Mode 5 TRANSFORM: (x & 1) * (-3) has no_ovf==1 (range [-3, 3]) and MUST exit on 0 * (-3) for -0,
    // while succeeding on 1 * (-3) == -3; wrapped 0 * (-3) | 0 must stay native and yield 0.
    {
        uint32_t neg0_ops[2] = {
            9u | (2u << 8) | (129u << 16), // t0 = elem & 1 (range [0, 1], so t0 * lane3 has no_ovf == 1 over all int32)
            2u | (11u << 8) | (3u << 16),
        };
        // Specifically test f->no_ovf == 1: (elem & 0) * lane3 has exact range [0, 0] (no_ovf == 1)
        // yet mathematically produces -0 when lane3 < 0, so it MUST exit.
        uint32_t noovf_neg0_ops[2] = {
            9u | (2u << 8) | (128u << 16),
            2u | (11u << 8) | (3u << 16),
        };
        uint8_t *kneg = bb_kernel_build(noovf_neg0_ops, 2, 5);
        assert(kneg != NULL);
        data[0] = 0;
        data[3] = (uint64_t)(uint32_t)(-3);
        for (int i = 0; i < 4; ++i) data[32 + i] = tag | (uint32_t)(i + 1);
        assert(bb_kernel_run(kneg, data, 4128, 4, 0) == 0);
        bb_kernel_free(kneg);

        // (elem & 1) * (lane3) with lane3 = -3: non-zero product succeeds (-3), zero product exits (-0).
        uint8_t *kneg1 = bb_kernel_build(neg0_ops, 2, 5);
        assert(kneg1 != NULL);
        data[0] = 0;
        data[3] = (uint64_t)(uint32_t)(-3);
        data[32] = tag | 1u;
        assert(bb_kernel_run(kneg1, data, 4128, 1, 0) == 1);
        assert((int32_t)data[32] == -3);
        data[0] = 0;
        data[32] = tag | 0u;
        assert(bb_kernel_run(kneg1, data, 4128, 1, 0) == 0);
        bb_kernel_free(kneg1);

        // 0 * lane3 without | 0 exits; 0 * lane3 | 0 discards -0 and stays native (0).
        uint32_t zero_ops[1] = {
            2u | (128u << 8) | (3u << 16),
        };
        uint8_t *kzero = bb_kernel_build(zero_ops, 1, 5);
        assert(kzero != NULL);
        data[0] = 0;
        data[3] = (uint64_t)(uint32_t)(-3);
        for (int i = 0; i < 4; ++i) data[32 + i] = tag | (uint32_t)(i + 1);
        assert(bb_kernel_run(kzero, data, 4128, 4, 0) == 0);
        bb_kernel_free(kzero);

        uint32_t wrap_ops[2] = {
            2u | (128u << 8) | (3u << 16),
            10u | (11u << 8) | (128u << 16),
        };
        uint8_t *kwrap = bb_kernel_build(wrap_ops, 2, 5);
        assert(kwrap != NULL);
        data[0] = 0;
        data[3] = (uint64_t)(uint32_t)(-3);
        for (int i = 0; i < 4; ++i) data[32 + i] = tag | (uint32_t)(i + 1);
        assert(bb_kernel_run(kwrap, data, 4128, 4, 0) == 1);
        assert((int32_t)data[32] == 0 && (int32_t)data[35] == 0);
        bb_kernel_free(kwrap);
    }
    puts("native integer kernels passed");
    return 0;
#endif
}
