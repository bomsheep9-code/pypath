let pyodide = null;

async function boot() {
  try {
    importScripts("https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.js");
    pyodide = await loadPyodide();
    self.postMessage({ type: "ready" });
  } catch (error) {
    self.postMessage({ type: "boot-error", error: String(error?.message || error) });
  }
}

boot();

self.onmessage = async (event) => {
  const { id, code = "", stdin = "" } = event.data || {};
  if (!pyodide || !id) return;
  const source = JSON.stringify(String(code));
  const input = JSON.stringify(String(stdin));
  const runner = `
import sys, io, traceback, json
_source = ${source}
_input = ${input}
_old_in, _old_out, _old_err = sys.stdin, sys.stdout, sys.stderr
sys.stdin = io.StringIO(_input)
sys.stdout = io.StringIO()
sys.stderr = io.StringIO()
_result = {"stdout": "", "stderr": "", "error": ""}
try:
    exec(compile(_source, "<student>", "exec"), {"__name__": "__main__"})
except BaseException:
    _result["error"] = traceback.format_exc(limit=2)
finally:
    _result["stdout"] = sys.stdout.getvalue()
    _result["stderr"] = sys.stderr.getvalue()
    sys.stdin, sys.stdout, sys.stderr = _old_in, _old_out, _old_err
json.dumps(_result)
`;
  try {
    const result = await pyodide.runPythonAsync(runner);
    const jsResult = JSON.parse(String(result));
    self.postMessage({ type: "result", id, result: jsResult });
  } catch (error) {
    self.postMessage({ type: "result", id, result: { stdout: "", stderr: "", error: String(error?.message || error) } });
  }
};
