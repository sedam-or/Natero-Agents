#!/usr/bin/env python3
"""
Real Linux kernel PTY host for Natero.
Spawns any interactive CLI (agy, claude, codex, opencode, kiro-cli, aider, bash, etc.)
inside a genuine /dev/pts/N TTY.

Protocol (NDJSON over stdin/stdout):
  Startup config:
    - Either passed as JSON in argv[1], OR
    - If argv[1] == "--stdin-init", read first NDJSON line from stdin:
      {"type": "init", "cmd": [...], "cwd": "...", "cols": 120, "rows": 36, "env": {...}}
      (supports unlimited system prompts & env without hitting Linux MAX_ARG_STRLEN)

  Parent -> Host (stdin):
    {"type": "input", "b64": "<base64 bytes>"}
    {"type": "resize", "cols": 120, "rows": 36}
    {"type": "signal", "sig": "SIGINT"|"SIGTERM"|"SIGKILL"}

  Host -> Parent (stdout):
    {"type": "ready", "pid": 12345}
    {"type": "data", "b64": "<base64 bytes>"}
    {"type": "exit", "code": 0, "signal": 0}
"""

import base64
import contextlib
import ctypes
import errno
import fcntl
import json
import os
import pty
import select
import signal
import struct
import sys
import termios
import time


STDOUT_FD = 1
STDIN_FD = 0
PR_SET_PDEATHSIG = 1


def enable_parent_death_sig(sig_num: int = signal.SIGTERM) -> None:
    """Ask Linux kernel to deliver sig_num if parent Electron process dies unexpectedly."""
    if sys.platform != "linux":
        return
    with contextlib.suppress(Exception):
        libc = ctypes.CDLL("libc.so.6", use_errno=True)
        libc.prctl(PR_SET_PDEATHSIG, sig_num, 0, 0, 0)


def set_winsize(fd: int, rows: int, cols: int) -> None:
    rows = max(4, min(500, int(rows)))
    cols = max(10, min(500, int(cols)))
    winsize = struct.pack("HHHH", rows, cols, 0, 0)
    with contextlib.suppress(OSError):
        fcntl.ioctl(fd, termios.TIOCSWINSZ, winsize)


def write_all(fd: int, data: bytes) -> None:
    view = memoryview(data)
    total = len(view)
    written = 0
    while written < total:
        try:
            n = os.write(fd, view[written:])
            if n <= 0:
                break
            written += n
        except InterruptedError:
            continue
        except BlockingIOError:
            select.select([], [fd], [], 0.05)
        except OSError:
            break


def emit(obj: dict) -> None:
    payload = (json.dumps(obj, separators=(",", ":")) + "\n").encode("utf-8")
    write_all(STDOUT_FD, payload)


def close_inherited_fds(keep_max: int = 2) -> None:
    """Close all file descriptors > keep_max so Electron/Chromium FDs never leak into child CLIs."""
    fds = []
    try:
        for entry in os.listdir("/proc/self/fd"):
            with contextlib.suppress(ValueError):
                fd = int(entry)
                if fd > keep_max:
                    fds.append(fd)
    except OSError:
        os.closerange(keep_max + 1, 4096)
        return

    for fd in fds:
        with contextlib.suppress(OSError):
            os.close(fd)


def reset_child_signals() -> None:
    """Restore default signal dispositions (especially SIGPIPE which Python ignores)."""
    for sig_name in (
        "SIGPIPE",
        "SIGINT",
        "SIGTERM",
        "SIGQUIT",
        "SIGHUP",
        "SIGCHLD",
        "SIGTSTP",
        "SIGTTIN",
        "SIGTTOU",
    ):
        sig = getattr(signal, sig_name, None)
        if sig is not None:
            with contextlib.suppress(OSError, ValueError):
                signal.signal(sig, signal.SIG_DFL)


def read_stdin_init() -> dict:
    """Read a single NDJSON init line from stdin (blocking until newline or EOF)."""
    buf = bytearray()
    while True:
        try:
            chunk = os.read(STDIN_FD, 65536)
        except InterruptedError:
            continue
        if not chunk:
            raise RuntimeError("EOF before init message")
        buf.extend(chunk)
        nl = buf.find(b"\n")
        if nl != -1:
            line = bytes(buf[:nl]).strip()
            remainder = bytes(buf[nl + 1 :])
            cfg = json.loads(line.decode("utf-8"))
            cfg["_stdin_remainder"] = remainder
            return cfg


def signal_child_group(pid: int, sig_num: int) -> None:
    try:
        os.killpg(pid, sig_num)
    except OSError:
        with contextlib.suppress(OSError):
            os.kill(pid, sig_num)


def signal_pty_foreground_winch(master_fd: int, pid: int) -> None:
    signaled = False
    with contextlib.suppress(OSError):
        fg_pgrp = os.tcgetpgrp(master_fd)
        if fg_pgrp > 0:
            os.killpg(fg_pgrp, signal.SIGWINCH)
            signaled = True
    if not signaled:
        signal_child_group(pid, signal.SIGWINCH)


def main() -> int:
    if len(sys.argv) < 2:
        emit({"type": "exit", "code": 2, "signal": 0})
        return 2

    stdin_buf = b""
    try:
        if sys.argv[1] == "--stdin-init":
            cfg = read_stdin_init()
            stdin_buf = cfg.pop("_stdin_remainder", b"")
        else:
            cfg = json.loads(sys.argv[1])
    except Exception as exc:
        sys.stderr.write(f"pty-host init error: {exc}\r\n")
        emit({"type": "exit", "code": 2, "signal": 0})
        return 2

    cmd = cfg["cmd"]
    cwd = cfg.get("cwd") or os.getcwd()
    cols = int(cfg.get("cols", 120))
    rows = int(cfg.get("rows", 36))
    extra_env = cfg.get("env") or {}

    if cfg.get("replace_env"):
        env = {str(k): str(v) for k, v in extra_env.items() if v is not None}
    else:
        env = os.environ.copy()
        env.update({str(k): str(v) for k, v in extra_env.items() if v is not None})
    env.setdefault("TERM", "xterm-256color")
    env.setdefault("COLORTERM", "truecolor")

    master_fd, slave_fd = pty.openpty()
    set_winsize(slave_fd, rows, cols)

    pid = os.fork()
    if pid == 0:
        # Child process inside new session & controlling PTY
        try:
            os.close(master_fd)
            os.setsid()
            with contextlib.suppress(OSError):
                fcntl.ioctl(slave_fd, termios.TIOCSCTTY, 0)
            os.dup2(slave_fd, 0)
            os.dup2(slave_fd, 1)
            os.dup2(slave_fd, 2)
            if slave_fd > 2:
                os.close(slave_fd)
            close_inherited_fds(2)
            reset_child_signals()
            with contextlib.suppress(OSError):
                os.chdir(cwd)
            # Intentional PTY exec: cmd/env are built by main.cjs buildCleanChildEnv() (env denylist, shell:false).
            import shutil
            exe = cmd[0] if os.path.isabs(cmd[0]) else (shutil.which(cmd[0], path=env.get("PATH")) or "")
            if not exe or not os.path.isfile(exe) or not os.access(exe, os.X_OK):
                raise FileNotFoundError(f"Executable not found or not executable: {cmd[0]}")
            os.environ.clear()
            os.environ.update(env)
            os.execv(exe, cmd)  # nosemgrep: python.lang.security.audit.dangerous-os-exec-tainted-env-args.dangerous-os-exec-tainted-env-args
        except OSError as exc:
            with contextlib.suppress(OSError):
                os.write(2, f"Failed to exec {cmd[0]}: {exc}\r\n".encode("utf-8", errors="replace"))
            os._exit(127)

    # Parent PTY bridge loop
    os.close(slave_fd)
    set_winsize(master_fd, rows, cols)

    initial_ppid = os.getppid()
    enable_parent_death_sig(signal.SIGTERM)

    # Forward host SIGTERM/SIGHUP cleanly to child process group and break out into finally:
    stop_requested = False

    def handle_host_term(_signum, _frame):
        nonlocal stop_requested
        stop_requested = True

    signal.signal(signal.SIGTERM, handle_host_term)
    signal.signal(signal.SIGHUP, handle_host_term)

    # Re-check in case parent died before prctl(PR_SET_PDEATHSIG) took effect
    if os.getppid() != initial_ppid:
        stop_requested = True

    emit({"type": "ready", "pid": pid})

    os.set_blocking(master_fd, False)
    os.set_blocking(STDIN_FD, False)

    stdin_open = True
    write_buf = bytearray()
    child_exited = False
    exit_code = 0
    exit_sig = 0

    def reap_child() -> bool:
        nonlocal child_exited, exit_code, exit_sig
        if child_exited:
            return True
        try:
            wpid, status = os.waitpid(pid, os.WNOHANG)
            if wpid == pid:
                child_exited = True
                if os.WIFEXITED(status):
                    exit_code = os.WEXITSTATUS(status)
                elif os.WIFSIGNALED(status):
                    exit_sig = os.WTERMSIG(status)
                    exit_code = 128 + exit_sig
                return True
        except ChildProcessError:
            child_exited = True
            return True
        return False

    def handle_control_line(line: bytes) -> None:
        nonlocal write_buf
        line = line.strip()
        if not line:
            return
        try:
            msg = json.loads(line.decode("utf-8"))
        except Exception:
            return
        mtype = msg.get("type")
        if mtype == "input":
            raw = base64.b64decode(msg.get("b64", ""))
            if raw:
                write_buf.extend(raw)
        elif mtype == "resize":
            set_winsize(master_fd, msg.get("rows", 36), msg.get("cols", 120))
            signal_pty_foreground_winch(master_fd, pid)
        elif mtype == "signal":
            sig_name = msg.get("sig", "SIGTERM")
            sig_num = getattr(signal, sig_name, signal.SIGTERM)
            signal_child_group(pid, sig_num)

    # Process any pipelined commands that arrived with --stdin-init
    while b"\n" in stdin_buf:
        line, stdin_buf = stdin_buf.split(b"\n", 1)
        handle_control_line(line)

    try:
        while True:
            if stop_requested or os.getppid() != initial_ppid:
                break

            rlist = [master_fd]
            if stdin_open:
                rlist.append(STDIN_FD)
            wlist = [master_fd] if write_buf else []

            try:
                readable, writable, _ = select.select(rlist, wlist, [], 0.05)
            except (InterruptedError, ValueError):
                if stop_requested:
                    break
                continue

            if stop_requested:
                break

            if master_fd in writable and write_buf:
                try:
                    n = os.write(master_fd, write_buf[:16384])
                    if n > 0:
                        del write_buf[:n]
                except OSError as exc:
                    if exc.errno in (errno.EIO, errno.EBADF, errno.EPIPE):
                        write_buf.clear()
                    elif exc.errno != errno.EAGAIN:
                        write_buf.clear()

            if master_fd in readable:
                eof = False
                # Read available bursts without starving stdin/writes
                for _ in range(8):
                    try:
                        chunk = os.read(master_fd, 32768)
                        if not chunk:
                            eof = True
                            break
                        emit({"type": "data", "b64": base64.b64encode(chunk).decode("ascii")})
                    except OSError as exc:
                        if exc.errno in (errno.EIO, errno.EBADF):
                            eof = True
                        break
                if eof:
                    reap_child()
                    break

            if stdin_open and STDIN_FD in readable:
                try:
                    in_chunk = os.read(STDIN_FD, 32768)
                    if not in_chunk:
                        stop_requested = True
                        break
                    else:
                        stdin_buf += in_chunk
                        while b"\n" in stdin_buf:
                            line, stdin_buf = stdin_buf.split(b"\n", 1)
                            handle_control_line(line)
                except OSError as exc:
                    if exc.errno != errno.EAGAIN:
                        stop_requested = True
                        break

            if reap_child():
                # Drain any remaining buffered PTY output before exiting
                drain_deadline = time.monotonic() + 0.12
                while time.monotonic() < drain_deadline:
                    try:
                        r_drain, _, _ = select.select([master_fd], [], [], 0.02)
                    except (InterruptedError, ValueError):
                        break
                    if not r_drain:
                        break
                    try:
                        chunk = os.read(master_fd, 32768)
                        if not chunk:
                            break
                        emit({"type": "data", "b64": base64.b64encode(chunk).decode("ascii")})
                    except OSError:
                        break
                break
    finally:
        # Close master_fd first so kernel delivers SIGHUP to controlling terminal foreground pgrp (e.g. bash -l)
        with contextlib.suppress(OSError):
            os.close(master_fd)
        if not reap_child():
            signal_child_group(pid, signal.SIGHUP)
            signal_child_group(pid, signal.SIGTERM)
            deadline = time.monotonic() + 0.35
            while time.monotonic() < deadline and not reap_child():
                time.sleep(0.02)
            if not child_exited:
                signal_child_group(pid, signal.SIGKILL)
                kill_deadline = time.monotonic() + 0.3
                while time.monotonic() < kill_deadline and not reap_child():
                    time.sleep(0.02)

    emit({"type": "exit", "code": exit_code, "signal": exit_sig})
    return 0


if __name__ == "__main__":
    sys.exit(main())
