// Ambiguous original notation, checked against the worked solutions.
// Match complete expressions only. Keep source text for fallback and copying.
export const reviewed = new Map([
  ["(p⁴'⁵⁶)³·p²'⁷⁸ : p⁵'³¹ / p¹'¹⁵", "((p⁴'⁵⁶)³·p²'⁷⁸)/(p⁵'³¹·p¹'¹⁵)"],
  ["tg φ = DD₁ / 3√2 = 5/(3√2) = 5√2/6 ⇒ φ = arctg(5√2/6)",
   "tg φ = DD₁ / (3√2) = 5/(3√2) = 5√2/6 ⇒ φ = arctg(5√2/6)"],
  ["2x/3x=2/3","2x/(3x)=2/3"], ["3x/4x=3/4","3x/(4x)=3/4"],
  ["k=0,95x/5x=0,19=19%","k=0,95x/(5x)=0,19=19%"],
  ["R′(α)=2v₀²·cos 2α/g","R′(α)=2v₀²·cos(2α)/g"],
  ["t=2v₀sinα/g","t=2v₀sin(α)/g"], ["R(α)=v₀²·sin 2α/g","R(α)=v₀²·sin(2α)/g"],
  ["3=2·30·sinα/10 ⟹ sinα=0,5 ⟹ α=30°","3=2·30·sin(α)/10 ⟹ sinα=0,5 ⟹ α=30°"],
  ["tg2α=2sinαcosα/(2cos²α−1)","tg2α=2sin(α)cos(α)/(2cos²α−1)"],
  ["8²·⁸·16²·⁴/32³·² = 2⁸·⁴·2⁹·⁶/2¹⁶ = 2⁸·⁴⁺⁹·⁶⁻¹⁶ = 2² = 4",
   "8²'⁸·16²'⁴/32³'² = 2⁸'⁴·2⁹'⁶/2¹⁶ = 2⁸'⁴⁺⁹'⁶⁻¹⁶ = 2² = 4"],
  ["log₂₂₅10⁴=log₁₅²10⁴=2log₁₅10", "log₂₂₅10⁴=log_{15²}10⁴=2log₁₅10"],
]);
