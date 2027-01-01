"""Amplify release rules, including smoke tests and rollback ordering."""

from __future__ import annotations

from scripts.ci.release.common import SURFACE_RELEASE_SHA_EXPRESSION_RE

# The frontend release runs from the "AWS Amplify - Prod" environment under the
# frontend-only role; it carries no backend configuration at all.
AMPLIFY_ENVIRONMENT_RULES = {
    r"environment:\s*\n\s*name:\s*AWS Amplify - Prod": "the AWS Amplify - Prod environment gate",
    r"AWS_ROLE_ARN:\s*\$\{\{\s*vars\.AWS_PROD_FRONTEND_ROLE_ARN\s*\}\}": (
        "the frontend-only OIDC role from the AWS Amplify - Prod environment"
    ),
}

FRONTEND_RULES = {
    **AMPLIFY_ENVIRONMENT_RULES,
    r'AMPLIFY_TIMEOUT_SECONDS:\s*"1200"': "the bounded Amplify deployment-helper timeout",
    r"AMPLIFY_ARTIFACT:.*releviz-amplify-" + SURFACE_RELEASE_SHA_EXPRESSION_RE + r"\.zip": (
        "a SHA-identified Amplify artifact"
    ),
    r"CANDIDATE_BRANCH:\s*candidate": "the Amplify candidate branch",
    r"PRODUCTION_BRANCH:\s*main": "the Amplify production branch",
    r"aws amplify update-app[\s\S]{0,120}--custom-headers": (
        "installation of the reviewed Amplify security headers"
    ),
    r'grep -Fq "https://\$\{API_DOMAIN\}" <<<"\$live_headers"': (
        "verification of the retained API connect-src policy"
    ),
    r"get-domain-association": "the live Amplify domain check",
    r'\.domainAssociation\.domainStatus == "AVAILABLE"': "an available Amplify domain",
    r"amplify-apex-target\.sh": "the Amplify apex target helper",
    r"list-resource-record-sets": "the canonical alias check",
    r"Detect live Amplify not-found routing": "live Amplify not-found routing detection",
    r"NOT_FOUND_RULE_LIVE:\s*\$\{\{\s*steps\.not_found_rule\.outputs\.live\s*\}\}": (
        "smoke tests keyed to the live Amplify not-found state"
    ),
    r"\$\{candidate_url\}/releviz-smoke-missing-\$\{DEPLOY_SHA\}/": (
        "candidate unknown-path 404 smoke"
    ),
    r"https://\$\{PROD_DOMAIN\}/releviz-smoke-missing-\$\{DEPLOY_SHA\}/\?missing_check=": (
        "canonical unknown-path 404 smoke"
    ),
    r'grep -Fq "Page not found"': "the exported Next 404 document in unknown-path smoke",
    r"Fail closed when an Amplify release job is active": "an active-job fail-closed gate",
    r'--build-arg "NEXT_PUBLIC_API_BASE_URL=https://\$\{API_DOMAIN\}"': (
        "the API subdomain baked into the ECS frontend fallback"
    ),
    r"\./src/web\s*\n\s*docker push": "an API-aware ECS frontend fallback build",
    r"run build:amplify": "the Amplify static build",
    r"validate_amplify_static_export\.py": "static export validation",
    r"jq -n --arg sha \"\$DEPLOY_SHA\" '\{sha: \$sha\}' >src/web/out/release\.json": (
        "a release identity in the artifact"
    ),
    r"unzip -tq \"\$AMPLIFY_ARTIFACT\"": "artifact integrity verification",
    r"sha256sum \"\$artifact_name\"": "an artifact checksum",
    r"retention-days:\s*90": "90-day rollback artifact retention",
    r"if-no-files-found:\s*error": "a required rollback artifact upload",
    r"Capture current Amplify production rollback point": "a captured rollback point",
    r"gh api[\s\S]{0,100}--method\s+GET": "an explicit read-only artifact API request",
    r"--paginate[\s\S]{0,100}--slurp": "complete paginated rollback artifact discovery",
    r"\.name\s*==\s*\$name": "exact rollback artifact-name matching",
    r"\.expired\s*==\s*false": "an unexpired rollback-artifact requirement",
    r"\.workflow_run\.head_sha\s*==\s*\$sha": "rollback artifact head-SHA binding",
    r"\.head_branch\s*==\s*\"main\"": "rollback artifact main-branch binding",
    (
        r"\.path == \"\.github/workflows/release\.yml\"\s*\n\s*"
        r"or \.path == \"\.github/workflows/release-frontend\.yml\"\s*\n\s*"
        r"or \.path == \"\.github/workflows/deploy-prod\.yml\""
    ): "rollback artifact production-workflow binding",
    r"\(\.event == \"workflow_dispatch\" or \.event == \"workflow_run\"\)": (
        "rollback artifact release-event binding"
    ),
    r"\.status\s*==\s*\"completed\"": "a completed trusted rollback workflow run",
    r"\.head_repository\.full_name == \$repository": "rollback artifact repository binding",
    r"digest-mismatch:\s*error": "rollback artifact digest verification",
    r"sha256sum --check --strict": "rollback artifact checksum verification",
    r"\(\^/\|\(\^\|/\)\\\.\\\.\(/\|\$\)\|\\\\\)": "rollback ZIP path-safety verification",
    r"grep -cx 'release\.json'": "a single rollback release identity",
    r"Deploy candidate Amplify branch": "a candidate deployment",
    r"Smoke candidate Amplify frontend and direct API boundary": "candidate smoke tests",
    r"strict-transport-security: max-age=31536000; includeSubDomains": "HSTS verification",
    r"connect-src 'self' https://\$\{API_DOMAIN\}": "CSP connect-src verification",
    r"jq -r '\.static_routes\[\]' src/web/amplify-routes\.json": "static route smoke",
    r"jq -r '\.legacy_redirects \| keys\[\]' src/web/amplify-routes\.json": (
        "legacy redirect smoke"
    ),
    r"/event/\?code=AMPLIFYSMOKE": "query-preserving redirect smoke",
    r"_next/static -type f -name '\*\.js'": "deployed JavaScript smoke",
    r"Access-Control-Request-Method: PUT": "a credentialed CORS preflight smoke",
    r"/authn/refresh/": "a protected refresh smoke",
    r'"DELETE /authn/sessions/"': "a protected session smoke",
    r"/admin/login/": "a Django admin smoke",
    r"csrfmiddlewaretoken": "a CSRF-protected admin POST smoke",
    r"Revalidate Amplify production rollback point": "a re-validated rollback point",
    r"Deploy production Amplify branch": "a production deployment",
    r"Smoke the production Amplify branch": "production branch smoke tests",
    r"id: canonical_smoke": "canonical production smoke tests",
    r"Roll back production Amplify branch after failed release": "an Amplify rollback",
    (
        r"always\(\) &&\s*\n\s*\(failure\(\) \|\| cancelled\(\)\) &&\s*\n\s*"
        r"steps\.canonical_smoke\.outcome != 'success' &&\s*\n\s*"
        r"steps\.previous_amplify_production\.outcome == 'success' &&\s*\n\s*"
        r"steps\.verify_previous_amplify_artifact\.outcome == 'success' &&\s*\n\s*"
        r"steps\.production_deploy\.outputs\.terminal_confirmed == 'true'"
    ): "a rollback gated on a verified artifact and a terminal production job",
}

# The frontend release must keep its steps in this order.
FRONTEND_RELEASE_ORDER = (
    "Install reviewed Amplify security headers",
    "Require the live Amplify domain to serve the production branch",
    "Detect live Amplify not-found routing",
    "Fail closed when an Amplify release job is active",
    "Build Amplify static artifact",
    "Retain immutable Amplify artifact for rollback",
    "Capture current Amplify production rollback point",
    "Resolve retained Amplify rollback artifact",
    "Download retained Amplify rollback artifact",
    "Verify retained Amplify rollback artifact",
    "Deploy candidate Amplify branch",
    "Smoke candidate Amplify frontend and direct API boundary",
    "Revalidate Amplify production rollback point",
    "Deploy production Amplify branch",
    "Smoke the production Amplify branch",
    "Run canonical production smoke tests",
    "Roll back production Amplify branch after failed release",
)
