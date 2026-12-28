# Contributing to Noise Kitchen

Problems and ideas are welcome as [issues](https://github.com/mhinkka/noise-kitchen/issues). For anything larger than a small fix, please open one before you write code, so that we can agree on it first.

## Before a pull request

1. Read [AGENTS.md](AGENTS.md). It is written for coding agents, but it is also the guide to the code for people: how it is laid out, its conventions and its known traps. It says which file of [docs/code](docs/code/) tells how each part works. [docs/recipes.md](docs/recipes.md) has step-by-step instructions for common changes, and [docs/decisions.md](docs/decisions.md) says why things are as they are.
2. Run `npm install`, and `npm run dev` to try the app as you change it.
3. Run `npm run check` (types, lint and tests). It must pass. While you work, `npm run check:changed` is quicker: types, and only the tests your changes can break. Add tests for new rules.
4. Update the [README](README.md) for anything a user would notice.

You may use coding agents, but you answer for what you send: read it and try it first.

## What cannot be included

- Code, samples, songs or lyrics by others, unless their license allows it and you say where they come from.
- New libraries, unless there is a very good reason. The app is kept small, and each library's license must go with the AGPL 3.

## The license of your contribution

Noise Kitchen is under the [GNU AGPL 3 or later](LICENSE), with an exception for what people make with it ([NOTICE](NOTICE)). To contribute you agree to the [Contributor License Agreement](CLA.md), by ticking the box in your pull request. In short:

- You keep your copyright.
- The maintainer may license your contribution under any terms, also commercial ones.
- What is included in the public source code also stays available as open source.
- You confirm that you have the right to contribute it, also as far as your employer is concerned.

The agreement itself is what counts, not this summary.
