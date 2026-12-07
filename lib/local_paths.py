"""Where this checkout keeps what is not in git: the Python side of lib/local-paths.mjs (same rules, same variables).

LOCAL_DATA  SOP_NLU_LOCAL_DATA, default <workspace>/local-data/soplang-nlu (installed models, lexicon, records, caches)
RUNS        SOP_NLU_RUNS, default <workspace>/runs/soplang-nlu/eval-results (one folder per measurement run)

Scripts import it with:  sys.path.insert(0, <repo>/lib); from local_paths import LOCAL_DATA, RUNS
Both values end without a slash; join with os.path.join or LOCAL_DATA + '/x'."""
import os

PACKAGE_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORKSPACE = os.path.dirname(PACKAGE_ROOT)
LOCAL_DATA = os.path.abspath(os.environ.get('SOP_NLU_LOCAL_DATA') or os.path.join(WORKSPACE, 'local-data', 'soplang-nlu'))
RUNS = os.path.abspath(os.environ.get('SOP_NLU_RUNS') or os.path.join(WORKSPACE, 'runs', 'soplang-nlu', 'eval-results'))
