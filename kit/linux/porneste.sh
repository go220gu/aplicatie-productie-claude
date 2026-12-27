#!/usr/bin/env bash
# Probă fără instalare: datele se păstrează în dosarul „date” de lângă acest fișier.
cd "$(dirname "$0")" && exec ./node porneste.mjs "$@"
