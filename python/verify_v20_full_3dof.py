#!/usr/bin/env python3
"""
BowlingLab V20 — Complete Powered 3-DOF Independent NumPy/SciPy Verification
============================================================================
Fixes Critical Defect 5 permanently:
  Instead of a reduced 2-DOF unpowered free-swing pendulum, this script independently
  implements the COMPLETE POWERED 3-DOF anthropometric bowling mechanism:
    - Shoulder + Wrist + Thumb Gate coupled 3x3 mass matrix M(q)
    - Coriolis/centrifugal bias & gravity terms
    - First-order electrical current loops (dI/dt) for all 3 motors
    - Speed-dependent torque envelopes (StepperOnline 34HS59 + Mitsubishi MELSERVO-J4)
    - Bidirectional transmission efficiency (eta / 1/eta)
    - Viscous joint damping & joint hard-stop bumpers
    - Normal contact retention force, pad friction, ball spin dynamics
    - Local 0.30 ms optical encoder PD & 4 ms scalar predictive gate controller
    - Physical release detection (Gate clear, Grip overload, Pocket slip)
    - Integrated with classic 4th-order Runge-Kutta (RK4) at dt = 0.10 ms
    - Cross-checks Configs A, B, D, E, F, modified arm mass (1.50 kg, 2.79 kg), and
      fault scenarios (sharedTimingDelay, gripWear, motorThermalDerate) against V20 TS!
"""

import json
import math
import subprocess
import sys
from pathlib import Path
import numpy as np
from scipy.integrate import solve_ivp

ROOT = Path(__file__).resolve().parent.parent
RAD = math.pi / 180.0
RPM_PER_RAD_S = 60.0 / (2.0 * math.pi)
G_ACC = 9.81


def clip(x: float, lo: float, hi: float) -> float:
    return lo if x < lo else (hi if x > hi else x)


def stepper_torque(rpm: float, volts: float) -> float:
    s = abs(rpm)
    if volts >= 60:
        pts = [
            (0, 9.0), (30, 9.0), (60, 8.7), (90, 8.3), (120, 7.9), (150, 7.4), (180, 6.6),
            (210, 5.9), (240, 5.2), (270, 4.8), (300, 4.5), (330, 4.1), (360, 3.6),
            (390, 3.4), (420, 3.1), (450, 2.9), (510, 2.5), (600, 2.1), (690, 1.9),
            (810, 1.7), (900, 1.5), (1020, 1.4), (1200, 1.25),
        ]
    else:
        pts = [
            (0, 9.0), (30, 9.0), (60, 8.7), (90, 8.3), (120, 7.3), (150, 6.4), (180, 5.4),
            (210, 4.8), (240, 4.4), (270, 4.0), (300, 3.5), (330, 3.2), (360, 2.9),
            (390, 2.7), (420, 2.4), (450, 2.3), (510, 2.0), (600, 1.6), (690, 1.5),
            (810, 1.3), (900, 1.2),
        ]
    if s > pts[-1][0] + 1e-8:
        return 0.0
    for i in range(1, len(pts)):
        x0, y0 = pts[i - 1]
        x1, y1 = pts[i]
        if s <= x1:
            return y0 + (y1 - y0) * (s - x0) / (x1 - x0)
    return pts[-1][1]


def ramp(s: float, length: float, amp: float):
    v = clip(s / length, 0.0, 1.0)
    p = amp * v * v * (3.0 - 2.0 * v)
    d = (6.0 * amp * v * (1.0 - v)) / length
    dd = (6.0 * amp * (1.0 - 2.0 * v)) / (length * length) if 0.0 < v < 1.0 else 0.0
    return np.array([p, d, dd], dtype=float)


def run_powered_3dof_rk4(
    cfg: str,
    ma_override=None,
    jitter_ms: float = 0.0,
    shared_delay: bool = False,
    grip_wear: bool = False,
    thermal_derate: bool = False,
    dt: float = 0.0001,
):
    """Independent full powered 3-DOF forward dynamics + electrical current loops + RK4."""
    B = cfg != "A"
    improved = cfg in ("D", "E", "F")
    uses_local = cfg in ("E", "F")
    uses_pred = cfg == "F"
    is_v16_delayed = cfg == "D"

    L = 0.71 if B else 0.32
    H = 0.09
    servo_ma = math.pi * (0.02**2 - 0.018**2) * 0.71 * 2700.0
    ma = float(ma_override) if ma_override is not None else (servo_ma if B else 2.187)
    mh = 0.17 if B else 0.815
    mt = 0.032805 if B else 0.143
    m = 0.16
    R = 0.036
    Ib = 0.4 * m * R * R

    ratio0 = 6.0 if B else 3.0
    ratios = np.array([ratio0, 4.0, 3.0], dtype=float)
    rot = np.array([0.00433 if B else 0.0004, 0.0000371, 0.0000221 if improved else 0.00000777], dtype=float)
    J = rot * (ratios**2)

    cap = np.array([66.8 if B else 6.3, 4.5 if B else 2.0, (2.2 if improved else 1.1) if B else 0.45], dtype=float)
    rated = np.array([22.3 if B else 4.0, 1.3, 0.64 if improved else 0.32], dtype=float)
    amps = np.array([34.0 if B else 6.0, 2.6, 1.3 if improved else 0.8], dtype=float)
    max_curr = np.array([103.0 if B else 10.0, 9.1, 4.6 if improved else 2.5], dtype=float)
    max_rpm = np.array([5000.0 if B else 1200.0, 6000.0, 6000.0], dtype=float)
    V_bus = 200.0 if B else 60.0
    eta = 0.92
    current_pct = 82.0 if thermal_derate else 100.0
    grip = 0.42 if grip_wear else 0.65
    retention = 210.0 if grip_wear else 300.0
    pre = 81.0
    spring_k = 0.045
    lever_mm = 4.0
    lag_ms = 1.0
    delay_sense_ms = 0.15 if uses_local else 0.0
    noise_deg = 0.02005352283 if uses_local else 0.0
    gate_gain = 35.0 if cfg == "F" else 25.0
    lead_ms = {"A": 0.0, "B": -3.5, "D": 1.95, "E": 2.10, "F": 2.55}[cfg]

    goal_kmh = 125.0
    goal_ang_deg = -3.0
    target_spin = -450.0
    start = -(110.0 if B else 65.0) * RAD
    end = -goal_ang_deg * RAD
    arc = end - start
    sw = 0.20
    om = (goal_kmh / 3.6) / (L + H + (H * sw * 2.0) / arc)
    T = (2.0 * arc) / om
    stop = (2.0 * (1.75 - end)) / om
    tg = 0.032 if B else 0.054
    t_open = T - 0.58 * tg + lead_ms * 0.001
    tf = T * 0.48
    tw = T - tf
    duration = T + max(0.24, stop + 0.09)

    def matrices(q, w, load, nom=False):
        ma_u = 0.457705 if nom else ma
        mh_u = 0.17 if nom else mh
        a, b, c = q
        l = H * 0.58
        d = H * 0.5
        t_c = 0.027
        I_arm = ma_u * ((L * L) / 3.0 + (0.02**2 + 0.018**2) / 4.0) if B else (0.022581 + ma_u * 0.06463**2)
        hand_I = (mh_u * (H * H + 0.05**2)) / 12.0 if B else 0.0017
        P = mh_u + mt + load
        F = L * (mh_u * d + mt * l + load * H)
        Gc = L * mt * t_c
        U = l * mt * t_c
        diag = np.array([
            I_arm + P * L * L,
            hand_I + mh_u * d * d + mt * l * l + load * H * H,
            mt * (t_c * t_c + (0.054**2 + 0.025**2) / 12.0),
        ])
        C0 = F * math.cos(a - b)
        C1 = Gc * math.cos(a - c)
        C2 = U * math.cos(b - c)
        S0 = F * math.sin(a - b)
        S1 = Gc * math.sin(a - c)
        S2 = U * math.sin(b - c)
        grav = np.array([
            G_ACC * (ma_u * (L / 2.0 if B else 0.06463) + P * L),
            G_ACC * (mh_u * d + mt * l + load * H),
            G_ACC * mt * t_c,
        ])
        bias = np.array([
            S0 * w[1] ** 2 + S1 * w[2] ** 2 - grav[0] * math.sin(a),
            -S0 * w[0] ** 2 + S2 * w[2] ** 2 - grav[1] * math.sin(b),
            -S1 * w[0] ** 2 - S2 * w[1] ** 2 - grav[2] * math.sin(c),
        ])
        M = np.array([
            [diag[0] + J[0] + J[1], C0 - J[1], C1],
            [C0 - J[1], diag[1] + J[1] + J[2], C2 - J[2]],
            [C1, C2 - J[2], diag[2] + J[2]],
        ])
        ke = 0.5 * float(w @ M @ w)
        pe = float(grav @ np.cos(q))
        return M, bias, ke, pe

    # Mutable controller state sampled strictly on discrete 0.30 ms local clock
    ctrl_state = {"last_sample": -1.0, "adjust": 0.0, "seen": 0.0, "phase_est": 0.0}

    def ref_profile(t, q, w, update_local=False):
        u = clip(t / T, 0.0, 1.0)
        h = clip((t - T) / stop, 0.0, 1.0)
        pos_f = lambda x: x**3 - 0.5 * x**4
        vel_f = lambda x: x * x * (3.0 - 2.0 * x)
        A = np.array([
            start + om * (T * pos_f(u) + stop * (h - pos_f(h))),
            om * (vel_f(u) - vel_f(h)),
            om * 6.0 * ((u * (1.0 - u)) / T - (h * (1.0 - h)) / stop),
        ])
        W = ramp(t - tw, 2.0 * tf, 2.0 * sw)
        W[0] -= sw

        phase = t - t_open - jitter_ms * 0.001
        if improved and phase >= 0.0:
            inc_jit = is_v16_delayed or uses_local
            phase = t - t_open + (-jitter_ms * 0.001 if inc_jit else 0.0)
            phase += clip((q[0] - A[0] + 0.003 * (w[0] - A[1])) / om, -0.001, 0.001)

        if update_local and uses_local and t > t_open - 0.004 and t - ctrl_state["last_sample"] >= 0.00029999:
            ctrl_state["last_sample"] = t
            enc = lambda x: round(x * 65536.0) / 65536.0
            age = delay_sense_ms * 0.001
            g_vel = round((w[2] - w[1]) * 100.0) / 100.0
            seen = enc(q[2] - q[1] - age * g_vel) + noise_deg * RAD * math.sin(t * 2921.0)
            phase_est = clip((enc(q[0]) - A[0] + 0.003 * (w[0] - A[1])) / om, -0.001, 0.001)
            local_clock = t - t_open + phase_est - (jitter_ms * 0.001 if shared_delay else 0.0)
            g_goal = ramp(local_clock, tg, 1.48)
            ig = mt * (0.027**2 + (0.054**2 + 0.025**2) / 12.0) + J[2]
            kp = gate_gain
            adj = kp * (g_goal[0] - seen) + 1.76 * math.sqrt(kp * ig) * (g_goal[1] - g_vel)
            if uses_pred:
                lin = 0.0
                quad = 0.00004
                for hor in (0.001, 0.002, 0.003, 0.004):
                    inf = (0.5 * hor * hor - 0.00075 * hor + (0.00075**2) * (1.0 - math.exp(-hor / 0.00075))) / ig
                    err = seen + g_vel * (age + hor) + 0.5 * g_goal[2] * hor * hor - ramp(local_clock + hor, tg, 1.48)[0]
                    lin += inf * err
                    quad += inf * inf
                adj += clip(-lin / quad, -0.55, 0.55)
            ctrl_state["seen"] = seen
            ctrl_state["phase_est"] = phase_est
            ctrl_state["adjust"] = adj

        G = ramp(phase, tg, 1.48)
        return A, W, G

    q = np.array([start, start - sw, start - sw], dtype=float)
    w = np.zeros(3, dtype=float)
    drive = np.zeros(3, dtype=float)
    spin = 0.0
    contact = 0.0
    held = True
    out = None
    reason = "Retained"
    pre_clip_s = 0.0

    def eval_rhs(t, q_n, w_n, I_n, s_n, is_held, reaction, update_local=False):
        load = m if is_held else 0.0
        M, bias, ke, pe = matrices(q_n, w_n, load, nom=False)
        A, W, G = ref_profile(t, q_n, w_n, update_local=update_local)
        Q = A + W
        C = Q + G
        M_id, b_id, _, _ = matrices(np.array([A[0], Q[0], C[0]]), np.array([A[1], Q[1], C[1]]), load, nom=improved)
        ff = b_id + M_id @ np.array([A[2], Q[2], C[2]])
        refs = [A, W, G]

        u = np.array([q_n[0], q_n[1] - q_n[0], q_n[2] - q_n[1]])
        v = np.array([w_n[0], w_n[1] - w_n[0], w_n[2] - w_n[1]])
        gap = u[2]
        normal = pre * clip(1.0 - (max(0.0, gap) / 0.81) ** 10, 0.0, 1.0) if is_held else 0.0
        pad = clip(0.039 - target_spin * 0.00005, 0.008, 0.085)
        slip = 0.036 * (w_n[1] - s_n) - pad * v[2] if is_held else 0.0
        friction = clip(25.0 * slip, -normal * grip, normal * grip)

        tau = np.zeros(3)
        di = np.zeros(3)
        clipped_now = False
        for i in range(3):
            rpm = v[i] * ratios[i] * RPM_PER_RAD_S
            vr = 1.0 if i > 0 else V_bus / (200.0 if B else 60.0)
            f = abs(rpm) / max_rpm[i] / vr
            limit = min(cap[i], [66.8, 4.5, 2.2 if improved else 1.1][i]) * (current_pct / 100.0) * clip((1.0 - f) / (0.5 if i > 0 else 0.4), 0.0, 1.0)
            if not B and i == 0:
                limit = min(cap[0] * (current_pct / 100.0), 0.7 * stepper_torque(rpm, V_bus))
            damp = [0.045, 0.006, 0.001][i]
            ks = [1400.0 if B else 75.0, 24.0, gate_gain if improved else 3.2][i]
            kd = 2.0 * math.sqrt(ks * (M_id if improved else M)[i, i]) * 0.88
            ff_sum = float(np.sum(ff[i:]))
            req_t = ff_sum + ks * (refs[i][0] - u[i]) + kd * (refs[i][1] - v[i]) + damp * v[i] + (spring_k * gap if i == 2 else 0.0)
            if i == 2 and uses_local and t > t_open - 0.004:
                req_t += ctrl_state["adjust"] - ks * (refs[i][0] - u[i]) - kd * (refs[i][1] - v[i])
            est = 0.92 if improved else eta
            cmd = (req_t / ratios[i]) * (1.0 / est if req_t * v[i] >= 0 else est)
            if abs(cmd) > limit + 1e-6:
                clipped_now = True
            kt = rated[i] / amps[i]
            target_i = clip(cmd, -limit, limit) / kt
            imax = max_curr[i] * (current_pct / 100.0)
            resp = lag_ms * 0.001 * (0.75 if i > 0 else 1.0)
            di[i] = (clip(target_i, -imax, imax) - I_n[i]) / resp
            applied = I_n[i] * kt
            pwr = applied * v[i] * ratios[i]
            eff = eta if pwr >= 0 else 1.0 / eta
            tau[i] = applied * ratios[i] * eff - damp * v[i] - (spring_k * gap if i == 2 else 0.0)

        reaction_t = reaction * lever_mm * 0.001 * (0.5 if improved else 1.0) if is_held else 0.0
        tau[2] += pad * friction - reaction_t

        for i in (1, 2):
            lo_s, hi_s = (-0.72, 0.72) if i == 1 else (0.0, 1.60)
            d_def = u[i] - clip(u[i], lo_s, hi_s)
            if d_def != 0.0:
                tau[i] -= (1800.0 if i == 1 else 450.0) * d_def + (2.0 if i == 1 else 0.22) * v[i]

        rhs_vec = np.array([
            tau[0] - tau[1] - bias[0],
            tau[1] - tau[2] - friction * R - bias[1],
            tau[2] - bias[2],
        ])
        a = np.linalg.solve(M, rhs_vec)
        ax, az = 0.0, G_ACC
        vx, vz = 0.0, 0.0
        for i in range(2):
            ln = H if i else L
            X = ln * math.sin(q_n[i])
            Z = ln * math.cos(q_n[i])
            vx += Z * w_n[i]
            vz -= X * w_n[i]
            ax += Z * a[i] - X * w_n[i] * w_n[i]
            az -= X * a[i] + Z * w_n[i] * w_n[i]
        force = m * math.hypot(ax, az) if is_held else 0.0
        alpha_s = (friction * R) / Ib
        return a, di, alpha_s, vx, vz, force, normal, slip, gap, clipped_now

    steps = int(round(duration / dt))
    for j in range(steps):
        t = j * dt
        # Classic 4th-order Runge-Kutta (RK4) integration
        a1, di1, al1, vx1, vz1, f1, n1, sl1, gap1, clip1 = eval_rhs(t, q, w, drive, spin, held, contact, update_local=True)
        contact = f1
        if held and clip1:
            pre_clip_s += dt

        q2 = q + 0.5 * dt * w
        w2 = w + 0.5 * dt * a1
        d2 = drive + 0.5 * dt * di1
        s2 = spin + 0.5 * dt * al1
        a2, di2, al2, *_ = eval_rhs(t + 0.5 * dt, q2, w2, d2, s2, held, contact)

        q3 = q + 0.5 * dt * w2
        w3 = w + 0.5 * dt * a2
        d3 = drive + 0.5 * dt * di2
        s3 = spin + 0.5 * dt * al2
        a3, di3, al3, *_ = eval_rhs(t + 0.5 * dt, q3, w3, d3, s3, held, contact)

        q4 = q + dt * w3
        w4 = w + dt * a3
        d4 = drive + dt * di3
        s4 = spin + dt * al3
        a4, di4, al4, *_ = eval_rhs(t + dt, q4, w4, d4, s4, held, contact)

        q = q + (dt / 6.0) * (w + 2.0 * w2 + 2.0 * w3 + w4)
        w = w + (dt / 6.0) * (a1 + 2.0 * a2 + 2.0 * a3 + a4)
        drive = drive + (dt / 6.0) * (di1 + 2.0 * di2 + 2.0 * di3 + di4)
        spin = spin + (dt / 6.0) * (al1 + 2.0 * al2 + 2.0 * al3 + al4)

        if held:
            capacity = retention * (1.45 if improved else 1.0) * clip(1.0 - (max(gap1, 0.0) / 0.81) ** 10, 0.0, 1.0) + grip * n1
            fail = f1 > capacity
            clear = gap1 >= 0.72
            if fail or clear:
                held = False
                reason = "Gate clear" if clear else ("Grip overload" if gap1 < 0.08 else "Pocket slip")
                speed_kmh = math.hypot(vx1, vz1) * 3.6
                ang_deg = math.atan2(vz1, vx1) / RAD
                out = {
                    "time_ms": round(t * 1000.0, 2),
                    "speed_kmh": round(speed_kmh, 3),
                    "angle_deg": round(ang_deg, 3),
                    "reason": reason,
                    "pre_clip_ms": round(pre_clip_s * 1000.0, 2),
                }
                break

    return out


def fetch_ts_results(cases):
    js_code = f"""
import {{ simulateDelivery }} from './src/physics/simulator.ts';
const cases = {json.dumps(cases)};
const out = cases.map(c => {{
  const r = simulateDelivery(c.cfg, c.overrides, {{
    faultModel: c.faults,
    dt: 0.0001
  }});
  return {{
    id: c.id,
    speed_kmh: r.out ? Number(r.out.speed.toFixed(3)) : null,
    angle_deg: r.out ? Number(r.out.angle.toFixed(3)) : null,
    time_ms: r.out ? Number((r.out.time * 1000).toFixed(2)) : null,
    reason: r.reason,
  }};
}});
console.log(JSON.stringify(out));
"""
    raw = subprocess.check_output(["npx", "tsx", "-e", js_code], cwd=str(ROOT), text=True)
    return {item["id"]: item for item in json.loads(raw.strip())}


def reduced_2dof_scipy_unit_benchmark():
    """Preserves reduced 2-DOF unpowered energy conservation benchmark via scipy.integrate.solve_ivp."""
    L, H, ma, mh, mb = 0.71, 0.09, 0.457705, 0.17, 0.16
    Ia, Ih, Ib = ma * L * L / 12.0, mh * H * H / 3.0, 0.4 * mb * 0.036**2
    J0 = 36.0 * 0.00433

    def M_mat(q1):
        c1 = math.cos(q1)
        m11 = J0 + Ia + ma * (0.5 * L) ** 2 + Ih + Ib + (mh + mb) * (L * L + H * H + 2 * L * H * c1)
        m12 = Ih + Ib + (mh + mb) * (H * H + L * H * c1)
        m22 = Ih + Ib + (mh + mb) * H * H
        return np.array([[m11, m12], [m12, m22]])

    def E_tot(y):
        q, qd = y[:2], y[2:]
        ke = 0.5 * float(qd @ M_mat(q[1]) @ qd)
        pe = ma * G_ACC * 0.5 * L * math.cos(q[0]) + (mh + mb) * G_ACC * (L * math.cos(q[0]) + H * math.cos(q[0] + q[1]))
        return ke + pe

    def rhs(_, y):
        q, qd = y[:2], y[2:]
        M = M_mat(q[1])
        h_c = -(mh + mb) * L * H * math.sin(q[1])
        c0 = h_c * (2 * qd[0] * qd[1] + qd[1] ** 2)
        c1 = -h_c * (qd[0] ** 2)
        g0 = -(ma * 0.5 * L + (mh + mb) * L) * G_ACC * math.sin(q[0]) - (mh + mb) * H * G_ACC * math.sin(q[0] + q[1])
        g1 = -(mh + mb) * H * G_ACC * math.sin(q[0] + q[1])
        qdd = np.linalg.solve(M, np.array([-(c0 + g0), -(c1 + g1)]))
        return np.concatenate([qd, qdd])

    y0 = np.array([-1.2, 0.35, 12.0, -4.0])
    sol = solve_ivp(rhs, (0.0, 0.25), y0, method="DOP853", rtol=1e-10, atol=1e-12)
    e0, e1 = E_tot(y0), E_tot(sol.y[:, -1])
    drift_pct = abs(e1 - e0) / max(abs(e0), 1e-9) * 100.0
    return {"method": "SciPy DOP853 (rtol=1e-10)", "energy_drift_pct": drift_pct}


def main():
    test_cases = [
        {"id": "A_nom", "cfg": "A", "overrides": {}, "faults": {}, "py": dict(cfg="A")},
        {"id": "B_nom", "cfg": "B", "overrides": {}, "faults": {}, "py": dict(cfg="B")},
        {"id": "D_nom", "cfg": "D", "overrides": {}, "faults": {}, "py": dict(cfg="D")},
        {"id": "E_nom", "cfg": "E", "overrides": {}, "faults": {}, "py": dict(cfg="E")},
        {"id": "F_nom", "cfg": "F", "overrides": {}, "faults": {}, "py": dict(cfg="F")},
        {"id": "F_ma_1_5", "cfg": "F", "overrides": {"ma": 1.5}, "faults": {}, "py": dict(cfg="F", ma_override=1.5)},
        {"id": "F_ma_2_79", "cfg": "F", "overrides": {"ma": 2.79}, "faults": {}, "py": dict(cfg="F", ma_override=2.79)},
        {"id": "F_shared_2ms", "cfg": "F", "overrides": {"jitter": 2.0}, "faults": {"sharedTimingDelay": True}, "py": dict(cfg="F", jitter_ms=2.0, shared_delay=True)},
        {"id": "F_grip_wear", "cfg": "F", "overrides": {}, "faults": {"gripWear": True}, "py": dict(cfg="F", grip_wear=True)},
        {"id": "F_thermal", "cfg": "F", "overrides": {}, "faults": {"motorThermalDerate": True}, "py": dict(cfg="F", thermal_derate=True)},
    ]

    ts_map = fetch_ts_results([{"id": c["id"], "cfg": c["cfg"], "overrides": c["overrides"], "faults": c["faults"]} for c in test_cases])
    bench2d = reduced_2dof_scipy_unit_benchmark()

    print("=== BowlingLab V20 — Complete Powered 3-DOF Independent Python RK4 Verification ===")
    print(f"Unit Benchmark (Reduced 2-DOF SciPy DOP853): energy drift = {bench2d['energy_drift_pct']:.10f}%")

    rows = []
    all_ok = True
    for c in test_cases:
        py_res = run_powered_3dof_rk4(**c["py"])
        ts_res = ts_map[c["id"]]
        dv_pct = abs(py_res["speed_kmh"] - ts_res["speed_kmh"]) / max(ts_res["speed_kmh"], 1e-6) * 100.0
        dang = abs(py_res["angle_deg"] - ts_res["angle_deg"])
        ok = dv_pct < 0.5 and dang < 0.35
        if not ok:
            all_ok = False
        print(
            f"  {c['id']:13s} | PY={py_res['speed_kmh']:7.2f} km/h, {py_res['angle_deg']:+6.2f}° ({py_res['reason']:13s}) | "
            f"TS={ts_res['speed_kmh']:7.2f} km/h, {ts_res['angle_deg']:+6.2f}° ({ts_res['reason']:13s}) | "
            f"Δv={dv_pct:.3f}%, Δang={dang:.3f}° {'OK' if ok else 'FAIL'}"
        )
        rows.append({
            "case": c["id"],
            "python_rk4": py_res,
            "typescript_rk2": ts_res,
            "delta_speed_pct": round(dv_pct, 4),
            "delta_angle_deg": round(dang, 4),
            "passed": ok,
        })

    out = {
        "solver": "Complete Powered 3-DOF RK4 (NumPy + SciPy)",
        "reduced_2dof_unit_benchmark": bench2d,
        "cases": rows,
        "all_passed": all_ok,
    }
    out_path = ROOT / "python" / "v20_independent_verification.json"
    out_path.write_text(json.dumps(out, indent=2))
    print(f"Saved -> {out_path}")
    if not all_ok:
        sys.exit(1)
    print("ALL COMPLETE POWERED 3-DOF PYTHON VERIFICATIONS PASSED.")


if __name__ == "__main__":
    main()
