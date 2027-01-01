def membership_deletes(queries):
    """The captured DELETE statements that touch the membership table."""

    return [
        query["sql"]
        for query in queries
        if query["sql"].startswith("DELETE") and "participant_groups" in query["sql"]
    ]
