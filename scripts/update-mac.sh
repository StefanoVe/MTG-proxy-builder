#!/bin/sh
pid="$1"; app="$2"; dmg="$3"; work="$(dirname "$dmg")"; mnt="$work/mnt"
exec >"$work.log" 2>&1
i=0
while kill -0 "$pid" 2>/dev/null; do
  i=$((i + 1))
  if [ "$i" -gt 300 ]; then exit 1; fi
  sleep 0.2
done
mkdir -p "$mnt"
if hdiutil attach "$dmg" -nobrowse -readonly -noverify -mountpoint "$mnt"; then
  src="$(find "$mnt" -maxdepth 1 -name '*.app' | head -n 1)"
  new="$app.new"; old="$app.old"
  rm -rf "$new" "$old"
  if [ -n "$src" ] && ditto "$src" "$new"; then
    xattr -dr com.apple.quarantine "$new" 2>/dev/null
    if mv "$app" "$old"; then
      if mv "$new" "$app"; then rm -rf "$old"; else mv "$old" "$app"; fi
    fi
  fi
  rm -rf "$new"
  hdiutil detach "$mnt" -quiet || hdiutil detach "$mnt" -force -quiet
fi
rm -rf "$work"
open "$app"
