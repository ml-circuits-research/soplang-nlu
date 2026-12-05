#!/usr/bin/env bash
# Samples memory every N seconds while the local LLM server runs: MemAvailable, used, page cache, the server's RSS and
# the GPU memory nvidia-smi gives the server process. One tab-separated line per sample.
#   scripts/mem-sample.sh <server pid> <out.tsv> [seconds = 5]
pid=$1 out=$2 every=${3:-5}
echo -e "time\tmem_available_mb\tmem_used_mb\tcache_mb\tserver_rss_mb\tserver_gpu_mb" > "$out"
while kill -0 "$pid" 2>/dev/null; do
  read -r avail cache total free < <(awk '/^MemAvailable:/{a=$2}/^Cached:/{c=$2}/^MemTotal:/{t=$2}/^MemFree:/{f=$2}END{print a,c,t,f}' /proc/meminfo)
  rss=$(awk '/^VmRSS:/{print $2}' /proc/"$pid"/status 2>/dev/null)
  gpu=$(nvidia-smi --query-compute-apps=pid,used_memory --format=csv,noheader,nounits 2>/dev/null | awk -F', ' -v p="$pid" '$1==p{print $2}')
  echo -e "$(date +%T)\t$((avail/1024))\t$(((total-avail)/1024))\t$((cache/1024))\t$((${rss:-0}/1024))\t${gpu:-?}" >> "$out"
  sleep "$every"
done
