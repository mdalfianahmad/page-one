#!/usr/bin/env python3
"""
check_disjoint.py — verify that no two parallel sessions claim the same file.

Usage:
    python3 check_disjoint.py <manifest.json>

Manifest format:
{
  "foundation": ["lib/types.ts", "lib/storage.ts", "migrations/*", "package.json"],
  "sessions": {
    "A-upload":  {"creates": ["app/upload/**", "lib/upload/**"],
                  "reads":   ["lib/types.ts", "lib/storage.ts"]},
    "B-search":  {"creates": ["app/search/**"],
                  "reads":   ["lib/types.ts"]}
  }
}

Checks:
  1. No two sessions' `creates` patterns overlap.
  2. No session creates something the foundation already owns.
  3. Every `reads` entry is owned by the foundation (not by a peer session).
  4. Known high-collision files are foundation-owned, not session-owned.

Overlap is detected on normalized glob prefixes — patterns are compared by the
directory they root at, since two sessions writing anywhere under the same
directory is already a merge risk.
"""

import sys
import json
from itertools import combinations

# Files that collide across parallel branches if any session edits them.
HIGH_COLLISION = [
    "package.json", "package-lock.json", "pnpm-lock.yaml", "yarn.lock",
    "tsconfig.json", "next.config", "tailwind.config", "middleware",
    "migrations", "schema.prisma", "globals.css", ".env.example",
]


def root_of(pattern):
    """Normalize a glob to the path prefix it roots at."""
    p = pattern.strip().lstrip("./")
    for stop in ("**", "*"):
        if stop in p:
            p = p.split(stop)[0]
    return p.rstrip("/")


def overlaps(a, b):
    """True if two normalized roots could contain the same file."""
    if not a or not b:
        return True  # a bare '*' claims everything
    return a == b or a.startswith(b + "/") or b.startswith(a + "/")


def main():
    if len(sys.argv) != 2:
        print("usage: python3 check_disjoint.py <manifest.json>")
        sys.exit(1)

    try:
        with open(sys.argv[1]) as f:
            m = json.load(f)
    except (OSError, json.JSONDecodeError) as e:
        print(f"could not read manifest: {e}")
        sys.exit(1)

    foundation = [root_of(p) for p in m.get("foundation", [])]
    sessions = m.get("sessions", {})
    problems = []

    print(f"== disjointness check: {len(sessions)} parallel sessions ==\n")

    # 1. Pairwise session overlap
    for (n1, s1), (n2, s2) in combinations(sessions.items(), 2):
        for p1 in s1.get("creates", []):
            for p2 in s2.get("creates", []):
                if overlaps(root_of(p1), root_of(p2)):
                    problems.append(
                        f"COLLISION: '{n1}' creates {p1} and '{n2}' creates {p2} "
                        f"— same path root. Move to foundation or merge the sessions.")

    # 2. Session creating foundation-owned paths
    for name, s in sessions.items():
        for p in s.get("creates", []):
            for fp in foundation:
                if overlaps(root_of(p), fp):
                    problems.append(
                        f"FOUNDATION OVERLAP: '{name}' creates {p}, which the "
                        f"foundation already owns ({fp}). Sessions must not "
                        f"recreate foundation files.")

    # 3. Reads that aren't foundation-owned
    for name, s in sessions.items():
        for p in s.get("reads", []):
            if not any(overlaps(root_of(p), fp) for fp in foundation):
                problems.append(
                    f"UNOWNED READ: '{name}' reads {p}, which the foundation does "
                    f"not own. If a peer session creates it, this is a cross-"
                    f"dependency — parallel sessions may only depend on foundation.")

    # 4. High-collision files claimed by a session
    for name, s in sessions.items():
        for p in s.get("creates", []):
            for hc in HIGH_COLLISION:
                if hc in p:
                    problems.append(
                        f"HIGH-COLLISION FILE: '{name}' claims {p}. Files like "
                        f"{hc} conflict on every parallel merge — foundation must "
                        f"own it.")

    if not problems:
        print("All pairs disjoint. No foundation overlap. All reads foundation-owned.")
        print(f"Sessions safe to run in parallel: {', '.join(sessions)}")
    else:
        seen = set()
        for p in problems:
            if p not in seen:
                print(f"[problem] {p}")
                seen.add(p)
        print(f"\n{len(seen)} problem(s). Fix the plan before generating prompts.")
        sys.exit(2)


if __name__ == "__main__":
    main()
