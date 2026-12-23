# Security

## Report a problem privately

Please don't report security problems in public issues or pull requests. Use GitHub's private vulnerability reporting: open [a new report](https://github.com/Kinggoz18/armature/security/advisories/new), or go to the Security tab and choose "Report a vulnerability". Only the maintainer can read it.

Say what an attacker could do, how to reproduce it on the latest `main`, and which commit and operating system you tested. Never include real keys or other people's data.

You should hear back within 7 days. Please give the problem a reasonable time to be fixed before you talk about it in public.

## How Armature is meant to be safe

- **Programs a model writes** run in a closed browser page with no network. Armature files from other people are treated the same way, and only the parts of a scene are read from them.
- **Exports** contain the program, three.js and Armature's player. A program that asks for a file of your machine is refused.
- **Keys** typed into the app stay in memory. On macOS they go into the Keychain only if you ask. They are never written to a file, logged or sent back to the window.
- **Paid models** are refused on the command line unless you add `--allow-hosted`.
- **The app and the HTTP server** listen on this machine only and need a secret token.

If you find a way round any of these, please report it.

## Supported versions

Fixes go into the latest `main`.
