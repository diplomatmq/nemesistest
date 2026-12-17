"""Print relevant direct calls from first-party Python files without executing them."""
import ast
from pathlib import Path

root=Path(__file__).resolve().parents[1]/"app"
tracked={"do_POST","world_request","_permit","save_put","run","strike","spend","transaction","donate","stars_paid"}
for source in ("server","energy","open_world"):
    tree=ast.parse((root/(source+".py")).read_text(encoding="utf-8"))
    for fn in ast.walk(tree):
        if isinstance(fn,ast.FunctionDef) and fn.name in tracked:
            names={ast.unparse(call.func) for call in ast.walk(fn) if isinstance(call,ast.Call)}
            print(source+"."+fn.name,"→",", ".join(sorted(n for n in names if n.startswith(("open_world.","energy.","wallet.","server.","_","db.","self.record")) or n in tracked)))
