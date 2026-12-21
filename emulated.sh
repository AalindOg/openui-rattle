#!/bin/bash
set -eu
kit=${KIT:-$PWD/rattle}
opts=(--rm -i --network none --cap-drop ALL --read-only --security-opt=no-new-privileges --user "$(id -u):$(id -g)" -v "${QEMU:?set QEMU}:/q:ro" -w /work)
docker run "${opts[@]}" -v "$kit:/rt:ro" -v "$PWD:/work" alpine:latest /q -cpu max /rt/bin/rattle build --unproved --crate-name ripple --output ripple --library-crates core,os,access,heap,global,alloc,std $(for c in core os access heap global alloc std; do printf '%s=/rt/lib/%s.rti ' "$c" "$c";done) ripple=src/main.rt,core,std
docker run "${opts[@]}" -v "$PWD:/work:ro" python:3.11-slim python -c 'import tests,unittest,subprocess;orig=subprocess.Popen;subprocess.Popen=lambda a,**kw:orig(["/q","-cpu","max",*a],**kw);unittest.main(module=tests,verbosity=2)'
docker run "${opts[@]}" -v "$PWD:/work:ro" alpine:latest /q -cpu max /work/ripple < rollout.openui
