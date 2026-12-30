/* Blood's MSVC-targeted IR calls __chkstk.  Delegate to MinGW's real probe;
 * it touches each intervening guard page and preserves the ABI's RAX behavior. */
        .text
        .globl __chkstk
        .def __chkstk; .scl 2; .type 32; .endef
__chkstk:
        jmp ___chkstk_ms
