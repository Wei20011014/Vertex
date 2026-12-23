"""Rebuild the public oscillator notebook, data and PDF with ReportLab 4.4.9.
用 ReportLab 4.4.9 重新生成公开的振子示例笔记本、数据和 PDF。
"""
import base64
import hashlib
import inspect
import io
import json
from math import cos, log10, pi, sin, sqrt
from pathlib import Path

from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
from reportlab.pdfgen.canvas import Canvas

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "app" / "assets"
NOTEBOOK = "examples/Oscillator.ipynb"

# These definitions also appear verbatim in the notebook.
# 在笔记本中复用下列定义，保证两处代码一致。
A = 1.0
omega = 2.0
phi = 0.0
times = [i / 10 for i in range(1, 61)]
steps = (0.1, 0.05, 0.025, 0.01)


def x(t):
    return A * cos(omega * t + phi)


def velocity(t):
    return -A * omega * sin(omega * t + phi)


def forward(t, h):
    return (x(t + h) - x(t)) / h


def central(t, h):
    return (x(t + h) - x(t - h)) / (2 * h)


def errors(method, h):
    return [method(t, h) - velocity(t) for t in times]


def metrics(residuals):
    n = len(residuals)
    rmse = sqrt(sum(e * e for e in residuals) / n)
    mae = sum(abs(e) for e in residuals) / n
    maximum = max(abs(e) for e in residuals)
    return dict(n=n, rmse=rmse, mae=mae, max_abs=maximum)


def verify():
    assert len(times) == 60 and times[0] == 0.1 and times[-1] == 6.0
    assert x(0) == 1 and velocity(0) == 0
    for h in steps:
        f = metrics(errors(forward, h))
        c = metrics(errors(central, h))
        assert 0 < c["rmse"] < f["rmse"]
        for m in (f, c):
            assert m["mae"] <= m["rmse"] <= m["max_abs"]
        for t in times:
            reference = velocity(t) * sin(omega * h) / (omega * h)
            assert abs(central(t, h) - reference) < 1e-12


def sources(*functions):
    return "\n\n".join(inspect.getsource(fn).strip() for fn in functions)


def notebook():
    constants = (
        "from math import cos, sin, sqrt\n\n"
        f"A = {A}\nomega = {omega}\nphi = {phi}\n"
        "times = [i / 10 for i in range(1, 61)]\n"
        f"steps = {steps}\n\n"
    )
    cells = [
        (
            "# Motion / 简谐运动\n\n"
            "A spring oscillates with amplitude $A=1$ m, angular frequency "
            "$\\omega=2$ rad/s and phase $\\phi=0$. We evaluate velocity at 60 times "
            "from 0.1 to 6.0 s. The step $h$ is independent of this evaluation grid.\n\n"
            "弹簧振子的振幅为 1 米，角频率为 2 弧度每秒，初相位为零。"
            "我们在 0.1 到 6.0 秒之间的 60 个时刻估计速度，差分步长可以独立调整。"
        ),
        constants + sources(x),
        (
            "## Velocity / 速度\n\n"
            "Compare the exact derivative with two slopes. Forward differences use "
            "$t$ and $t+h$. Central differences use $t-h$ and $t+h$.\n\n"
            "比较两种斜率和精确导数。前向差分用当前与后一时刻，中心差分用前后两个时刻。"
            "这里可以在任意时刻计算位置，包括测量区间以外的时刻。"
        ),
        sources(velocity, forward, central),
        (
            "## Error / 误差\n\n"
            "Subtract the exact velocity from each estimate. Compute root mean square "
            "error (RMSE), mean absolute error (MAE) and maximum absolute error in m/s.\n\n"
            "用估计速度减去精确速度，计算均方根误差、平均绝对误差与最大绝对误差，单位均为米每秒。"
        ),
        sources(errors, metrics),
        (
            "## Compare step sizes / 比较步长\n\n"
            "Halve the step from 0.1 to 0.05 s. How much does RMSE decrease for each method?\n\n"
            "把步长从 0.1 秒减至 0.05 秒，观察两种方法的均方根误差分别变为原来的几分之一。"
        ),
        (
            'print("Method / 方法     h (s)     RMSE         MAE          max |e|")\n'
            'for method, label in [(forward, "Forward / 前向"), (central, "Central / 中心")]:\n'
            "    for h in steps:\n"
            "        m = metrics(errors(method, h))\n"
            '        print(f"{label} {h:6.3f} {m[\'rmse\']:12.8f} {m[\'mae\']:12.8f} {m[\'max_abs\']:12.8f}")'
        ),
        (
            "## Check the result / 核对结果\n\n"
            "The sine subtraction identity gives an independent check for every central difference.\n\n"
            "利用三角函数的和差化积公式，逐点核对中心差分的计算结果。"
        ),
        sources(verify) + '\n\nverify()\nprint("Checks passed / 检验通过")',
    ]
    content = []
    for i, body in enumerate(cells):
        cell = {"cell_type": "code" if i % 2 else "markdown", "metadata": {}, "source": body}
        if i % 2:
            cell.update(execution_count=None, outputs=[])
        content.append(cell)
    return {
        "cells": content,
        "metadata": {"kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"}},
        "nbformat": 4,
        "nbformat_minor": 4,
    }


def digest(payload):
    return hashlib.sha256(payload).hexdigest()


def experiments():
    for method, mode in [(forward, "Forward / 前向差分"), (central, "Central / 中心差分")]:
        for h in steps:
            result = metrics(errors(method, h))
            # Limit only the stored digits to keep the bundle stable across libm versions.
            # 只对存储的数值取舍，减少数学库版本带来的微小差异。
            overall = {key: round(value, 12) for key, value in result.items()}
            run = {
                "id": f"{method.__name__}-{h}",
                "time": "0.1–6.0 s",
                "cfg": {"library": "Python", "mode": mode, "dt": h, "method": method.__name__},
                "overall": overall,
            }
            encoded = json.dumps(run, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
            yield {**run, "hash": digest(encoded.encode("utf-8"))}


# All illustrations use vector paths. CJK text uses a standard PDF CID font reference.
# 插图均由矢量线条绘制，中文采用标准 PDF CID 字体引用。
INK = "#162742"
MUTED = "#53657e"
PURPLE = "#5541d2"
TEAL = "#00796f"
ORANGE = "#b35319"
GRID = "#dbe3ef"
PAPER = "#f4f6fb"
CN = "STSong-Light"
SANS = "Helvetica"
BOLD = "Helvetica-Bold"


class Guide:
    def __init__(self):
        pdfmetrics.registerFont(UnicodeCIDFont(CN))
        self.buffer = io.BytesIO()
        self.c = Canvas(self.buffer, pagesize=(600, 760), pageCompression=1, invariant=True)
        self.c.setTitle("Vertex | The oscillator / 简谐振子")
        self.c.setAuthor("Vertex")
        self.c.setSubject("Finite differences / 有限差分")

    def label(self, left, top, value, size=12, color=INK, face=SANS, align="left"):
        c = self.c
        c.setFillColor(HexColor(color))
        c.setFont(face, size)
        draw = {"left": c.drawString, "middle": c.drawCentredString, "right": c.drawRightString}[align]
        draw(left, 760 - top, value)

    def cn(self, left, top, value, size=12, color=INK, align="left"):
        self.label(left, top, value, size, color, CN, align)

    def path(self, points, color=GRID, width=1, dashed=False):
        c = self.c
        c.saveState()
        c.setLineCap(1)
        c.setLineJoin(1)
        c.setStrokeColor(HexColor(color))
        c.setLineWidth(width)
        if dashed:
            c.setDash(4, 4)
        line = c.beginPath()
        line.moveTo(points[0][0], 760 - points[0][1])
        for a, b in points[1:]:
            line.lineTo(a, 760 - b)
        c.drawPath(line)
        c.restoreState()

    def dot(self, a, b, color, radius=4):
        self.c.setFillColor(HexColor(color))
        self.c.setStrokeColor(HexColor("#ffffff"))
        self.c.setLineWidth(1.3)
        self.c.circle(a, 760 - b, radius, stroke=1, fill=1)

    def frame(self, page, title, translation, ref):
        self.path([(46, 31), (53, 44), (61, 31)], PURPLE, 2.4)
        self.dot(46, 31, TEAL, 2.7)
        self.dot(61, 31, PURPLE, 2.7)
        self.label(69, 43, "Vertex", 16, INK, BOLD)
        self.label(224, 42, "THE OSCILLATOR", 9.5, MUTED, BOLD)
        self.cn(320, 42, "简谐振子", 11, MUTED)
        self.label(554, 42, f"0{page}   /   03", 11, PURPLE, BOLD, "right")
        self.path([(46, 60), (554, 60)])
        self.label(46, 106, title, 30, INK, BOLD)
        self.cn(554, 106, translation, 23, PURPLE, "right")
        self.path([(46, 698), (554, 698)])
        self.label(46, 725, "Oscillator.ipynb", 11, INK, BOLD)
        self.label(153, 725, f"Cell {ref}", 11, PURPLE)
        self.cn(194, 725, f"单元 {ref}", 11, PURPLE)
        self.label(495, 725, "Synthetic data", 10, MUTED, SANS, "right")
        self.cn(554, 725, "模拟数据", 11, MUTED, "right")

    def panel(self, start, end):
        self.c.setFillColor(HexColor(PAPER))
        self.c.roundRect(45, 760 - end, 510, end - start, 10, stroke=0, fill=1)

    def prompt(self, english, chinese):
        self.path([(48, 620), (48, 667)], TEAL, 3)
        self.label(62, 637, english, 12, TEAL, BOLD)
        self.cn(62, 660, chinese, 13, TEAL)

    def motion(self):
        self.frame(1, "Motion", "简谐运动", 2)
        self.label(46, 142, "Where is a mass on a spring after one second?", 16, INK, BOLD)
        self.cn(46, 167, "弹簧上的物体运动一秒后，位于什么位置？", 15)
        self.panel(194, 271)
        self.cn(66, 227, "x(t) = A cos(ωt + φ) = cos(2t)", 21, PURPLE)
        self.label(66, 251, "Amplitude 1 m, angular frequency 2 rad/s, phase 0", 11, INK)
        self.cn(535, 225, "位移随时间变化", 13, INK, "right")
        self.cn(535, 251, "振幅 1 米，角频率 2 弧度每秒，初相位为零", 10.5, MUTED, "right")
        fx = lambda t: 85 + 443 * t / (2 * pi)
        fy = lambda y: 389 - 65 * y
        self.label(46, 305, "x (m)", 11, INK, BOLD)
        self.cn(83, 305, "位移", 11, MUTED)
        for y in (-1, 0, 1):
            self.path([(85, fy(y)), (528, fy(y))], MUTED if y == 0 else GRID, 0.65)
            self.label(73, fy(y) + 4, str(y), 11, MUTED, SANS, "right")
        for t in range(7):
            self.label(fx(t), 477, str(t), 11, MUTED, SANS, "middle")
            self.path([(fx(t), 324), (fx(t), 454)], GRID, 0.6)
        self.path([(fx(i * pi / 200), fy(x(i * pi / 200))) for i in range(401)], PURPLE, 2.4)
        self.path([(fx(1), fy(x(1))), (fx(1), fy(0))], TEAL, 1.2, True)
        self.dot(fx(1), fy(x(1)), TEAL, 5)
        self.label(fx(1) - 10, fy(x(1)) + 6, f"{x(1):.3f} m", 11, TEAL, BOLD, "right")
        self.cn(490, 498, "时间", 11, MUTED, "right")
        self.label(528, 498, "t (s)", 11, INK, BOLD, "right")
        self.label(46, 542, "The mass starts 1 m to the right of equilibrium. At t = 1 s the displacement is", 12.5)
        self.label(46, 560, "about -0.416 m. The negative sign puts the mass to the left of equilibrium.", 12.5)
        self.cn(46, 588, "物体从平衡点右侧 1 米处出发。一秒后位移约为负 0.416 米，表示它位于平衡点左侧。", 12.5)
        self.prompt("Find the next peak. How long does one cycle take?", "找到下一个波峰。物体完成一次振动需要多长时间？")
        self.c.showPage()

    def speed(self):
        self.frame(2, "Velocity", "速度", 4)
        self.label(46, 142, "How accurately can two positions tell us the velocity?", 16, INK, BOLD)
        self.cn(46, 167, "只知道两个时刻的位置，估算的速度有多准？", 15)
        self.label(46, 203, "v(t) = -2 sin(2t)", 20, PURPLE, "Times-Italic")
        self.label(245, 202, "Exact velocity", 12, MUTED)
        self.cn(334, 202, "精确速度", 12, MUTED)
        t, h = 0.3, 0.1
        fx = lambda a: 104 + 372 * (a - 0.2) / 0.2
        fy = lambda y: 244 + 143 * (0.93 - y) / 0.25
        for y in (0.7, 0.8, 0.9):
            self.path([(80, fy(y)), (520, fy(y))], GRID)
            self.label(68, fy(y) + 3, f"{y:.1f}", 10, MUTED, SANS, "right")
        self.label(46, 238, "x (m)", 11, INK, BOLD)
        self.cn(83, 238, "位移", 11, MUTED)
        for a in (0.2, 0.3, 0.4):
            self.path([(fx(a), fy(x(a))), (fx(a), 390)], GRID)
            self.label(fx(a), 408, f"{a:.1f} s", 11, INK, BOLD, "middle")
        self.path([(fx(0.19 + i / 500), fy(x(0.19 + i / 500))) for i in range(111)], PURPLE, 2.2)
        self.path([(fx(a), fy(x(a))) for a in (0.2, 0.4)], TEAL, 2, True)
        self.path([(fx(a), fy(x(a))) for a in (0.3, 0.4)], ORANGE, 2, True)
        for a in (0.2, 0.3, 0.4):
            self.dot(fx(a), fy(x(a)), PURPLE, 4.5)
        self.label(317, 286, "t = 0.3 s", 12, PURPLE, BOLD)
        self.label(317, 303, f"v = {velocity(t):.4f} m/s", 12, PURPLE)
        self.panel(430, 526)
        for row, (fn, en, zh, expr, color) in enumerate((
            (forward, "Forward", "前向差分", "[x(t + h) - x(t)] / h", ORANGE),
            (central, "Central", "中心差分", "[x(t + h) - x(t - h)] / (2h)", TEAL),
        )):
            top = 462 + row * 40
            self.label(62, top, en, 12, color, BOLD)
            self.cn(121, top, zh, 12, color)
            self.label(196, top, expr, 14, INK, "Times-Italic")
            self.label(534, top, f"{fn(t, h):.4f} m/s", 12, color, BOLD, "right")
        self.label(46, 555, "At 0.3 s the central estimate uses positions 0.1 s on either side. The symmetry", 12.5)
        self.label(46, 573, "cancels the leading error from curvature.", 12.5)
        self.cn(46, 597, "中心差分取 0.3 秒前后各 0.1 秒的位置。对称取样可以抵消曲率引起的首项误差。", 12.5)
        self.prompt("At 0.3 s, can either method work without a future sample?", "如果只能使用截至 0.3 秒的数据，上面两种方法中有能直接使用的吗？")
        self.c.showPage()

    def error(self):
        self.frame(3, "Error", "误差", 6)
        self.label(46, 142, "What changes when the step gets smaller?", 16, INK, BOLD)
        self.cn(46, 167, "缩短差分步长，速度误差会怎样变化？", 15)
        self.label(46, 205, "RMSE = sqrt( mean( (estimate - exact velocity)² ) )", 16, PURPLE, BOLD)
        self.cn(46, 228, "均方根误差：先把各时刻的速度误差平方，再求平均，最后开平方。", 12)
        self.label(46, 261, "RMSE (m/s)", 11, INK, BOLD)
        self.cn(554, 261, "双对数坐标", 11, MUTED, "right")
        self.label(487, 261, "Log scales", 11, MUTED, SANS, "right")
        fx = lambda step: 114 + 386 * log10(step / 0.01)
        fy = lambda value: 297 - 34 * log10(value * 10)
        for exponent in range(1, 6):
            value = 10 ** -exponent
            self.label(98, fy(value) + 4, f"{value:.{exponent}f}", 10, MUTED, SANS, "right")
            self.path([(114, fy(value)), (500, fy(value))], GRID)
        for step in steps:
            self.path([(fx(step), 281), (fx(step), 433)], GRID)
            self.label(fx(step), 454, str(step), 11, INK, SANS, "middle")
        self.cn(463, 475, "步长", 11, MUTED)
        self.label(500, 475, "h (s)", 11, MUTED)
        for fn, color, en, zh, offset in (
            (forward, ORANGE, "Forward", "前向差分", 0),
            (central, TEAL, "Central", "中心差分", 1),
        ):
            points = [(fx(step), fy(metrics(errors(fn, step))["rmse"])) for step in steps]
            self.path(points, color, 2.2)
            for a, b in points:
                self.dot(a, b, color, 4.5)
            left = 60 + offset * 242
            self.dot(left, 498, color, 5)
            self.label(left + 11, 502, en, 12, color, BOLD)
            self.cn(left + 74, 502, zh, 12, color)
        self.label(46, 539, "We compare both methods at the same 60 times. Halving h from 0.1 to 0.05 s", 12.5)
        self.label(46, 557, "roughly halves the forward RMSE and quarters the central RMSE.", 12.5)
        self.cn(46, 583, "两种方法在相同的 60 个时刻进行比较。步长从 0.1 秒减至 0.05 秒时，前向差分的", 12.5)
        self.cn(46, 600, "均方根误差约减至原来的一半，中心差分的约减至原来的四分之一。", 12.5)
        self.prompt("Use the notebook to check the ratios when h goes from 0.05 to 0.025 s.", "在笔记本里把步长从 0.05 秒减至 0.025 秒，核对两种方法的误差比值。")
        self.c.showPage()

    def build(self):
        self.motion()
        self.speed()
        self.error()
        self.c.save()
        return self.buffer.getvalue()


def write_js(path, key, item):
    value = json.dumps(item, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    path.write_bytes(f"window.{key}={value};\n".encode("utf-8"))


def main():
    verify()
    nb = notebook()
    encoded = (json.dumps(nb, ensure_ascii=False, indent=1) + "\n").encode("utf-8")
    alias = ROOT / NOTEBOOK
    alias.parent.mkdir(exist_ok=True)
    alias.write_bytes(encoded)
    pdf = Guide().build()
    entry = {
        "name": alias.name,
        "path": NOTEBOOK,
        "cells": [{"kind": c["cell_type"], "source": c["source"]} for c in nb["cells"]],
    }
    study = {
        "nb": {"demo": entry},
        "runs": list(experiments()),
        "sources": {NOTEBOOK: digest(encoded), "Oscillator.pdf": digest(pdf)},
    }
    ASSETS.mkdir(exist_ok=True, parents=True)
    write_js(ASSETS / "study.js", "STUDY", study)
    write_js(ASSETS / "report.js", "BRIEF", base64.b64encode(pdf).decode("ascii"))
    print(f"{len(study['runs'])} runs / 组实验, {len(pdf)} PDF bytes / PDF 字节")


if __name__ == "__main__":
    main()
