// Runs Python in the browser with Pyodide. One message = one program run on one stdin.
import { loadPyodide } from "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.mjs";

const ready = loadPyodide();

const RUNNER = `
import sys, io, traceback
sys.stdin = io.StringIO(_stdin)
_out, _err = io.StringIO(), io.StringIO()
sys.stdout, sys.stderr = _out, _err
_ok = True
try:
    exec(compile(_code, "main.py", "exec"), {"__name__": "__main__"})
except SystemExit as e:
    _ok = e.code in (None, 0)
except BaseException:
    _ok = False
    _err.write(traceback.format_exc(limit=-3))
finally:
    sys.stdout, sys.stderr = sys.__stdout__, sys.__stderr__
`;

self.onmessage = async ({ data: { id, code, input } }) => {
  const py = await ready;
  py.globals.set("_code", code);
  py.globals.set("_stdin", input);
  const start = performance.now();
  await py.runPythonAsync(RUNNER);
  self.postMessage({
    id,
    stdout: py.globals.get("_out").getvalue(),
    stderr: py.globals.get("_err").getvalue(),
    status: py.globals.get("_ok") ? "ok" : "error",
    ms: Math.round(performance.now() - start),
  });
};
