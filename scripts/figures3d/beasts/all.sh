#!/bin/bash
# all.sh [list.json|some.json|rest] : builds creatures, 7 at a time. No argument = everything anew; rest = only what is missing; another list = those, and waits.
cd "$(dirname "$0")"; mkdir -p out; M=${1:-list.json}; P=pids; L=$M; F=force; T=log
[ $M = rest ] && { L=list.json; F=; }
case $M in list.json) rm -f out/*.bin out/*.pam out/*.webp;; rest) ;; *) P=pids_some; T=slog;; esac
[ -f $P ] && while read p; do grep -qa batch.mjs /proc/$p/cmdline 2>/dev/null && kill $p; done < $P; : > $P
for i in 0 1 2 3 4 5 6; do nohup nice -n 5 node batch.mjs $L $i 7 $F > $T$i.txt 2>&1 < /dev/null & echo $! >> $P; done
[ $P = pids_some ] && { wait; python3 skins.py; cat slog?.txt | grep -v done | cut -c1-200; }
exit 0
