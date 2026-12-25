---
title: 无限自旋链的虚时演化块抽取（iTEBD）
description: 针对含三体相互作用的无限一维自旋链，构造三格点胞 Vidal 规范 iMPS 与三体窗口 Trotter 演化门，通过 τ 退火与 Z₂ 对称保护计算基态能量、纠缠谱、规范不变关联长度与量子相变扫描
pubDate: 2026-11-11
tags:
  - 计算物理
  - iTEBD
  - MPS
  - 张量网络
  - 量子相变
  - Python
series: quantum-computational-physics
seriesOrder: 8
math: true
githubUrl: https://github.com/Eurekian/quantum-computational-physics/tree/main/08-itebd-infinite-chain
draft: false
---

## 问题与模型

有限尺寸 DMRG / 变分 MPS 需要处理边界效应与尺寸外推，而在平移不变的一维热力学极限（$N \to \infty$）下，可以直接使用 **无限矩阵乘积态（iMPS）** 配合 **虚时演化块抽取（iTEBD）** 投影基态：

$$
\ket{\psi_0} = \lim_{\beta \to \infty} \frac{e^{-\beta H}\ket{\psi_{\mathrm{init}}}}{\norm{e^{-\beta H}\ket{\psi_{\mathrm{init}}}}}.
$$

本讲研究含横场、最近邻 Ising 耦合与次近邻三体团簇相互作用的无限自旋-$1/2$ 链：

$$
H = \sum_{j \in \mathbb{Z}} \left[
  -(\sigma_j^x + \sigma_j^z \sigma_{j+1}^z)
  + g\left(\sigma_j^x \sigma_{j+1}^z \sigma_{j+2}^z + \sigma_j^z \sigma_{j+1}^z \sigma_{j+2}^x\right)
\right].
$$

该模型具有全局自旋翻转 $\mathbb{Z}_2$ 宇称对称性 $P = \prod_j \sigma_j^x$（与每个三格点局域项对易），且在三个特征参数点上给出严格或基准物理参照：

- **$g = 0$（临界横场 Ising 链）**：精确单格点基态能量 $E_0 = -4/\pi \approx -1.27323954$，精确横场磁化 $\ev{\sigma^x} = 2/\pi \approx 0.636620$；
- **$g \approx 0.428$（有限键维临界相变区）**：横场极化急剧抬升、纠缠熵与关联长度快速跨越相变；
- **$g = 0.5$（无阻挫精确直积点）**：所有格点取 $\sigma_j^x = +1$ 的直积态 $\ket{+\,+\,\cdots\,+}$ 同时极小化全部局域项，精确能量 $E_0 = -1$、$\ev{\sigma^x} = 1$、纠缠熵 $S = 0$、连通关联 $C(r) \equiv 0$。

## 方法与核心实现

### 三格点胞 Vidal 规范与三体窗口 Trotter 分解

由于哈密顿量包含连续三格点相互作用，天然采用**三格点平移周期**的 Vidal 正则表示：三个格点张量 $T_0, T_1, T_2$（形状 $(\chi, 2, \chi)$）与三条不等价键上的非负降序 Schmidt 奇异值向量 $G_0, G_1, G_2$ 交替排列。将总哈密顿量按模 3 划分为三组互不对易的窗口求和 $H = H_0 + H_1 + H_2$，其中每组内部各三格点窗口互不重叠，可在单个一阶 Trotter 步中并行作用 $8\times 8$ 局域虚时演化门 $U(\tau) = e^{-\tau \hat{h}}$。

单格点项与两格点项在三个重叠窗口间的分配存在两种自然写法：
1. **均分形式（`divided`）**：按窗口覆盖重数取权重，令 $\hat{h}_{\mathrm{div}} = -\frac{1}{3}(\sigma_1^x + \sigma_2^x + \sigma_3^x) - \frac{1}{2}(\sigma_1^z \sigma_2^z + \sigma_2^z \sigma_3^z) + g(\sigma_1^x \sigma_2^z \sigma_3^z + \sigma_1^z \sigma_2^z \sigma_3^x)$；
2. **首格点归属形式（`firstsite`）**：将 $-\sigma_1^x - \sigma_1^z \sigma_2^z$ 全部归入首个格点与首条键。

两者求和严格给出相同的无限链哈密顿量 $H$，因此在 $\tau \to 0$ 极限下收敛到同一基态能量，仅影响一阶 Trotter 误差的 $O(\tau)$ 前系数。

### 单窗口两步 SVD 更新与 $\tau$ 退火

每个扫描步（sweep）按 $r = 0, 1, 2$ 依次更新三个窗口：
1. 收缩外侧键权重与三格点张量构造窗口波函数 $\Theta_r = G_{(r-1)\bmod 3} T_r G_r T_{r+1} G_{r+1} T_{r+2} G_{(r+2)\bmod 3}$；
2. 作用 $8\times 8$ 演化门得到 $\Theta_r' = U(\tau)\Theta_r$；
3. 沿左侧切口做第一次 SVD 截断至 $D_s$，提取新 $T_r$ 与归一化的 $G_r$；再对右侧剩余张量做第二次 SVD 截断至 $D_s$，提取 $T_{r+1}$、归一化的 $G_{r+1}$ 与 $T_{r+2}$，并在两外端安全除回原外侧权重 $G_{(r-1)\bmod 3}^{-1}$ 与 $G_{(r+2)\bmod 3}^{-1}$。

演化步长按 **$\tau = 0.1 \to 0.01 \to 0.001$** 三档顺序退火（换档不重置张量），当连续若干步的最大奇异值变化 $\sum_{r=0}^2 \abs{\Delta G_r^{(0)}} < 10^{-10}$ 时进入下一档，兼顾快速投影与小步长精度。

```python
def update_window(st: State, r: int, U8: np.ndarray, Ds: int, scheme: str = "renorm"):
    theta = make_theta(st.T, st.G, r)
    theta_p = apply_gate(theta, U8)
    sp = split_two_svd(theta_p, st.G[(r - 1) % 3], st.G[(r + 2) % 3], Ds, scheme)
    st.T[r], st.G[r] = sp.T_r, sp.G_r
    st.T[(r + 1) % 3], st.G[(r + 1) % 3] = sp.T_r1, sp.G_r1
    st.T[(r + 2) % 3] = sp.T_r2
    return sp
```

### $\mathbb{Z}_2$ 对称初态与自发破缺分支

在有限键维 $D_s$ 下，若从完全无约束的普通随机张量（`symmetric=False`）出发，虚时演化会为了略微压低变分能量而自发破缺 $\mathbb{Z}_2$ 宇称对称性，落入 $\ev{\sigma^z} \neq 0$ 的对称破缺分支；若按偶、奇宇称荷块构造满足 $T[p,i,s,q,j] = T[p\oplus 1,i,s\oplus 1,q\oplus 1,j]$ 的 $\mathbb{Z}_2$ 块对称随机初态（`symmetric=True`，需偶数 $D_s$），由于 $[P, \hat{h}] = 0$，整条退火轨迹都会将 $\abs{\ev{\sigma^z}}$ 严格保护至机器精度（$\sim 10^{-11}\text{--}10^{-14}$）。

## 数值结果

### 退火收敛与三键 Schmidt 谱

在临界点 $g = 0.428,\ D_s = 6$ 处执行三档退火，能量在数十步内迅速贴近参考基态 $E = -1.01173114$，每次切换更小 $\tau$ 时 $\sum_r \abs{\Delta G_r^{(0)}}$ 出现一次短暂尖峰并随即指数下降至 $10^{-10}$ 容差以下。收敛后三条键上的 Schmidt 奇异值重合至 $\max_\alpha \abs{G_r - G_{r+1}} = 2.1\times 10^{-5}$，证实三格点胞恢复了单格点平移不变性。

![g=0.428 Ds=6 三档 τ 退火能量与奇异值收敛曲线](/media/qcp/08-itebd/convergence-anneal.webp)
*图 1：$g=0.428,\ D_s=6$ 下三档虚时退火（$\tau: 0.1 \to 0.01 \to 0.001$）的单格点能量与奇异值增量演化。*

![g=0.428 Ds=6 三条键的 Schmidt 奇异值与纠缠谱](/media/qcp/08-itebd/schmidt-spectra.webp)
*图 2：$g=0.428,\ D_s=6$ 收敛态在三条键上的 Schmidt 谱 $\lambda_\alpha$ 与纠缠能谱 $-\ln \lambda_\alpha$，三键高度重合。*

在 $g = 0$ 与 $g = 1.0$ 两个基准点上的关键校检如下（$D_s = 6$，对称初态）：

| 参数点 | 单格点能量 $E$ | 精确/参考值 | $\ev{\sigma^x}$ | $\max\abs{\ev{\sigma^z}}$ | 纠缠熵 $S$ |
| :---: | :---: | :---: | :---: | :---: | :---: |
| $g = 0$（临界 TFIM） | $-1.27319656$ | $-4/\pi = -1.27323954$ | $0.64043$（精确 $2/\pi = 0.63662$） | $9.37\times 10^{-9}$ | — |
| $g = 0.428$ | $-1.01173114$ | — | $0.86712$ | $2.43\times 10^{-11}$ | $0.28179$ |
| $g = 0.5$（无阻挫点） | $-1.00000000$ | $-1.00000000$ | $1.00000$ | $4.87\times 10^{-14}$ | $3.30\times 10^{-9}$ |
| $g = 1.0$ | $-1.24773876$ | $-1.24773876$ | $0.76639$ | $4.88\times 10^{-14}$ | $0.30879$ |

### 两种窗口划分的 $\tau \to 0$ 外推对比

对 $g = 1.0,\ D_s = 6$ 扫描 $\tau \in [2\times 10^{-4},\ 2\times 10^{-2}]$ 发现：`divided` 与 `firstsite` 两种窗口构造在 $\tau \to 0$ 时收束到完全一致的极限 $E(\tau \to 0) \approx -1.24786$（均略低于 $\tau = 10^{-3}$ 处的固定点 $-1.24774$），区别仅在于一阶 Trotter 误差斜率（`firstsite` 的 $O(\tau)$ 误差幅值约为 `divided` 的 $2.2\text{--}3.1$ 倍）。

![两种窗口哈密顿量划分的 Trotter 步长扫描对比](/media/qcp/08-itebd/tau-scan.webp)
*图 3：$g=1.0,\ D_s=6$ 下 `divided` 与 `firstsite` 两种窗口构造的 Trotter 步长标度对比。两者外推至同一 $\tau\to 0$ 变分极限，而对称均分的 `divided` 形式显著压低了一阶误差系数。*

### 参数 $g$ 扫描与规范不变关联长度

对 $g \in [0.30, 0.50]$ 扫描能量、$\ev{\sigma^x}$、纠缠熵 $S$ 及关联长度 $\xi$，可以清楚捕捉到跨越 $g_c \approx 0.428$ 并在 $g = 0.5$ 处完全退纠缠为精确直积态的过程：

| $g$ | $E$（对称初态） | $\ev{\sigma^x}$ | 纠缠熵 $S$ | $\xi_z$（连通关联） | $\max\abs{\ev{\sigma^z}}$（非对称初态） |
| :---: | :---: | :---: | :---: | :---: | :---: |
| $0.30$ | $-1.075301$ | $0.64784$ | $0.53252$ | $21.44$ | $0.56715$ |
| $0.40$ | $-1.023025$ | $0.70336$ | $0.51036$ | $17.39$ | $0.62487$ |
| $0.428$ | $-1.011731$ | $0.86712$ | $0.28179$ | $8.34$ | $0.86166$ |
| $0.45$ | $-1.005406$ | $0.96202$ | $0.09149$ | $3.28$ | $0.96784$ |
| $0.50$ | $-1.000000$ | $1.00000$ | $3.30\times 10^{-9}$ | $C \equiv 0$（直积态） | $1.00000$ |

![g=0.30 到 0.50 相变扫描、关联长度与对称破缺对照](/media/qcp/08-itebd/g-scan-xi.webp)
*图 4：$D_s=6$ 下沿 $g \in [0.30, 0.50]$ 的能量、横场磁化 $\ev{\sigma^x}$、规范不变关联长度 $\xi_z$ 以及非对称初态自发磁化 $\abs{\ev{\sigma^z}}_{\max}$ 扫描。*

此处有一个极易踩坑的数值细节：**在 $g = 0.5$ 的精确直积点，直接用转移矩阵次主本征值比 $\abs{\lambda_2 / \lambda_1} = 0.694$ 套用 $\xi = -3 / \ln\abs{\lambda_2 / \lambda_1}$ 会给出虚假的 $\xi \approx 8.2$**！原因在于退火末期存在 $\sim 10^{-6}$ 量级的数值残余尾部，在非严格正则规范下仍可产生 $O(1)$ 的转移矩阵次主本征值，但其与物理算符的耦合权重几乎为零。改用转移矩阵直接计算**规范不变的实空间连通关联函数** $C_\alpha(r) = \ev{\sigma_0^\alpha \sigma_r^\alpha} - \ev{\sigma^\alpha}^2$ 后，在 $g = 0.5$ 立即得到 $\max_r \abs{C_x(r)} = 1.57\times 10^{-10}$，严格还原直积态零关联。

### 附加检验：单胞周期、转移矩阵法与二阶 Trotter

1. **三格点胞 vs 六格点胞**：在 $g = 0.428$ 处冷启动 6 格点胞会自发破缺三格点平移不变性，落入能量略差的局部盆地（$\Delta E = 1.86\times 10^{-4}$）；若从收敛的 3 格点态复制暖启动，则保持平移不变且能量一致至 $3.96\times 10^{-7}$。
2. **窗口期望 vs 转移矩阵期望**：由于有限 $\tau$ 下 iTEBD 仅近似满足左右正则条件，直接用单窗口 $\Theta_r$ 计算的期望与用三格点胞转移矩阵左右主本征矢 $(l\vert,\ \vert r)$ 计算的精确无限链期望之间存在微小的规范偏差（$g = 0.428$ 时 $\Delta E = 2.88\times 10^{-5}$，$g = 1.0$ 时 $\Delta E = 6.18\times 10^{-4}$），随 $\tau \to 0$ 消失。
3. **二阶 Trotter 对照**：将每步改为对称拆分 $U_0(\tau/2) U_1(\tau/2) U_2(\tau) U_1(\tau/2) U_0(\tau/2)$ 后，在 $\tau = 10^{-3}$ 与 $g = 1.0$ 处一步即得 $E_{\text{2nd}} = -1.24781086$，相比一阶步长已直接消去 $O(\tau)$ 线性偏移。

## 源码与复现

完整脱敏的 Python 实现（`src/itebd/`：`model.py`、`tensors.py`、`itebd.py`、`observables.py`、`sixsite.py`）与全套单元测试已托管至独立代码仓库 [08-itebd-infinite-chain](https://github.com/Eurekian/quantum-computational-physics/tree/main/08-itebd-infinite-chain)，涵盖窗口重构精度（$O(10^{-15})$）、$g=0$ 精确 TFIM、$g=0.5$ 无阻挫直积态、规范不变关联长度与六格点胞对照测试。
