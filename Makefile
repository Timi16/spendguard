# The factory tests run against the built vault wasm, so `build` comes first.

.PHONY: build test fmt lint check

build:
	stellar contract build

test: build
	cargo test

fmt:
	cargo fmt --all

lint:
	cargo fmt --all --check
	cargo clippy --all-targets -- -D warnings

check: lint test
