# Quantitative Methodology

## 1. Monotone Cubic Hermite Interpolation (Fritsch-Carlson)

Published U.S. Treasury par yields cover 14 discrete maturities from `1M` (`1/12` yr) to `30Y` (`30` yr). To compare curves at non-standard maturities without introducing spline overshoot between closely spaced front-end bills (`1M`, `1.5M`, `2M`, `3M`, `4M`), Parline applies the Fritsch-Carlson monotone piecewise cubic Hermite interpolant (`pchip`). Tangent slopes are constrained to preserve monotonicity over strictly increasing segments and clamped to zero at local extrema.

## 2. Semiannual Zero-Coupon Spot & 1-Year Implied Forward Bootstrapping

From an interpolated semiannual par yield curve $c(T)$ at 0.5-year steps $T \in \{0.5, 1.0, \dots, 30.0\}$, Parline solves the discount factor $DF(T)$ recursively:

$$1 = \frac{c(T)}{2} \sum_{k=1}^{2T - 1} DF\left(\frac{k}{2}\right) + \left(1 + \frac{c(T)}{2}\right) DF(T)$$

The semiannual-compounded spot yield is $z(T) = 2 \left(DF(T)^{-1/(2T)} - 1\right)$. From $DF(T)$, the 1-year discrete forward rate starting at year $t$ is:

$$f(t, t+1) = 2 \left(\left(\frac{DF(t)}{DF(t+1)}\right)^{1/2} - 1\right)$$

## 3. Nelson-Siegel Parametric Fit

Parline fits the 4-parameter Nelson-Siegel curve:

$$y(\tau) = \beta_0 + \beta_1 \left(\frac{1 - e^{-\tau/\lambda}}{\tau/\lambda}\right) + \beta_2 \left(\frac{1 - e^{-\tau/\lambda}}{\tau/\lambda} - e^{-\tau/\lambda}\right)$$

Given $\lambda > 0$, $(\beta_0, \beta_1, \beta_2)$ is solved in closed form via ordinary least squares (normal equations with ridge stability), while $\lambda$ is optimized over a coarse grid followed by golden-section refinement to minimize root-mean-square error (RMSE) in basis points across all observed nominal tenors.

## 4. Breakeven Inflation & Funding Plumbing

- **Breakeven Inflation ($B_T$)**: Computed strictly on overlapping dates and matched tenors (`5Y`, `7Y`, `10Y`, `20Y`, `30Y`) as $y_{\text{nominal}}(T) - y_{\text{TIPS}}(T)$.
- **SOFR Dispersion**: $\text{Percentile}_{99} - \text{Percentile}_1$ reported in basis points from NY Fed secured reference rate distributions.
- **SOFR–EFFR Corridor Spread**: $\text{SOFR} - \text{EFFR}$ in basis points, indicating secured repo tightness relative to unsecured fed funds.
