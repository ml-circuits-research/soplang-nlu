# Where this checkout keeps what is not in git: the shell side of lib/local-paths.mjs (same rules, same variables).
# Source it, then use "$SOP_NLU_LOCAL_DATA/..." and "$SOP_NLU_RUNS/...":
#   . tools/local-paths.sh            (from the checkout root; scripts source it by their own path)
#   SOP_NLU_LOCAL_DATA  default <workspace>/local-data/soplang-nlu (installed models, lexicon, records, caches)
#   SOP_NLU_RUNS        default <workspace>/runs/soplang-nlu/eval-results (one folder per measurement run)
# <workspace> is the folder that holds this checkout. Both are exported, so the node and Python code started from the
# script sees the same folders.
_sop_nlu_root="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")/.." && pwd)"
SOP_NLU_LOCAL_DATA="${SOP_NLU_LOCAL_DATA:-$(dirname "$_sop_nlu_root")/local-data/soplang-nlu}"
SOP_NLU_RUNS="${SOP_NLU_RUNS:-$(dirname "$_sop_nlu_root")/runs/soplang-nlu/eval-results}"
export SOP_NLU_LOCAL_DATA SOP_NLU_RUNS
unset _sop_nlu_root
