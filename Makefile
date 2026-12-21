# Build using a Rattle compiler and precompiled RTI library directory
RATTLE ?= rattle
LIB ?= lib
CRATES = core os access heap global alloc std
.PHONY: build demo test
build:
	$(RATTLE) build --unproved --crate-name ripple --output ripple --library-crates core,os,access,heap,global,alloc,std $(foreach c,$(CRATES),$(c)=$(LIB)/$(c).rti) ripple=src/main.rt,core,std
test:
	python3 tests.py
demo:
	@{ while IFS= read -r line; do printf '%s\n' "$$line"; sleep 0.45; case "$$line" in hold*) printf ':click pause\n'; sleep 1;; esac; done < rollout.openui; printf ':set limit 2\n:toggle alert\n'; } | ./ripple
