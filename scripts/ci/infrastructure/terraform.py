"""Extract one Terraform resource or local assignment for scoped checks."""

from __future__ import annotations

import re


def resource_source(terraform_source: str, resource_type: str, resource_name: str) -> str:
    """Return one top-level resource stanza without attempting to parse HCL."""

    start = re.search(
        rf'(?m)^resource\s+"{re.escape(resource_type)}"\s+'
        rf'"{re.escape(resource_name)}"\s*\{{',
        terraform_source,
    )
    if start is None:
        return ""
    next_resource = re.search(
        r'(?m)^resource\s+"[^"]+"\s+"[^"]+"\s*\{',
        terraform_source[start.end() :],
    )
    end = (
        start.end() + next_resource.start() if next_resource is not None else len(terraform_source)
    )
    return terraform_source[start.start() : end]


def local_assignment_source(terraform_source: str, name: str) -> str:
    """Return one two-space-indented assignment from a top-level locals block."""

    start = re.search(
        rf"(?m)^  {re.escape(name)}\s*=",
        terraform_source,
    )
    if start is None:
        return ""
    next_assignment = re.search(
        r"(?m)^  [a-zA-Z_][a-zA-Z0-9_]*\s*=",
        terraform_source[start.end() :],
    )
    end = (
        start.end() + next_assignment.start()
        if next_assignment is not None
        else len(terraform_source)
    )
    return terraform_source[start.start() : end]
