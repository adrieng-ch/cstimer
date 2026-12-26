/** Per training method: the scramble type its cases come from, and its name if not the key */
export const methods: Record<string, { type: string; label?: string }> = {
    PLL: { type: "pll" },
    OLL: { type: "oll" },
    F2L: { type: "lsll2" },
    COLL: { type: "coll" },
    ZBLL: { type: "zbll" },
    EG0: { type: "222eg0", label: "EG0 (2x2)" },
    CLL: { type: "cll" },
    L3T: { type: "ftol3t", label: "L3T (FTO)" },
    TCP: { type: "ftotcp", label: "TCP (FTO)" },
};
