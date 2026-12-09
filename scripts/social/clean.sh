#!/bin/bash
pkill -f soc-profile; sleep 1
for p in $(lsof -iTCP -sTCP:LISTEN -P 2>/dev/null | grep node | awk '{print $2}'); do
  if lsof -p $p 2>/dev/null | grep cwd | grep -q "/private/tmp/social/ws"; then kill $p; fi
done
