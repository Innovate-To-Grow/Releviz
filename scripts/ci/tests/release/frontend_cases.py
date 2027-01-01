from .fixtures import BACKEND, FRONTEND

FRONTEND_CASES = (
    # Frontend: rollback point, smoke, ordering, rollback.
    (
        FRONTEND,
        "retention-days: 90",
        "retention-days: 1",
        "frontend release omits 90-day rollback artifact retention",
    ),
    (
        FRONTEND,
        "| select(.expired == false)",
        "| select(true)",
        "frontend release omits an unexpired rollback-artifact requirement",
    ),
    (
        FRONTEND,
        '(.event == "workflow_dispatch" or .event == "workflow_run")',
        '(.event == "workflow_dispatch" or .event == "push")',
        "frontend release omits rollback artifact release-event binding",
    ),
    (
        FRONTEND,
        "sha256sum --check --strict",
        "sha256sum",
        "frontend release omits rollback artifact checksum verification",
    ),
    (
        FRONTEND,
        "steps.verify_previous_amplify_artifact.outcome == 'success' &&",
        "true &&",
        "frontend release omits a rollback gated on a verified artifact and a "
        "terminal production job",
    ),
    (
        FRONTEND,
        "csrfmiddlewaretoken",
        "csrf",
        "frontend release omits a CSRF-protected admin POST smoke",
    ),
    (
        FRONTEND,
        'AMPLIFY_TIMEOUT_SECONDS: "1200"',
        'AMPLIFY_TIMEOUT_SECONDS: "60"',
        "frontend release omits the bounded Amplify deployment-helper timeout",
    ),
    # Amplify not-found routing: released by the backend plan and
    # smoked by every release that can see it.
    (
        FRONTEND,
        "NOT_FOUND_RULE_LIVE: ${{ steps.not_found_rule.outputs.live }}",
        'NOT_FOUND_RULE_LIVE: "false"',
        "frontend release omits smoke tests keyed to the live Amplify not-found state",
    ),
    (
        FRONTEND,
        "${candidate_url}/releviz-smoke-missing-${DEPLOY_SHA}/",
        "${candidate_url}/",
        "frontend release omits candidate unknown-path 404 smoke",
    ),
    (
        FRONTEND,
        "https://${PROD_DOMAIN}/releviz-smoke-missing-${DEPLOY_SHA}/?missing_check=",
        "https://${PROD_DOMAIN}/?missing_check=",
        "frontend release omits canonical unknown-path 404 smoke",
    ),
    (
        BACKEND,
        'grep -Fq "Page not found"',
        'grep -Fq "Not Found"',
        "backend release omits the exported Next 404 document in unknown-path smoke",
    ),
    (
        BACKEND,
        "https://${PROD_DOMAIN}/releviz-smoke-missing-${DEPLOY_SHA}/?missing_check=",
        "https://${PROD_DOMAIN}/?missing_check=",
        "backend release omits canonical unknown-path 404 smoke",
    ),
)
