#!/usr/bin/env bash
set -euo pipefail
: "${KANIDM_VERSION:?Missing KANIDM_VERSION}"

container="kanidm-theme-${GITHUB_RUN_ID:-local}-${GITHUB_RUN_ATTEMPT:-1}"
volume="$container-data"
image="docker.io/kanidm/tools:${KANIDM_VERSION}"
cache_dir="${RUNNER_TEMP:-/tmp}/kanidm-theme-cache"
mkdir -p "$cache_dir"
chmod 700 "$cache_dir"
printf '{}\n' > "$cache_dir/kanidm_tokens"
chmod 600 "$cache_dir/kanidm_tokens"
docker pull "$image"

# The client runs on the isolated CI runner, never against a real IdP.
cli() {
  docker run --rm --network host \
    --mount "type=volume,source=$volume,target=/data,readonly" \
    --mount "type=bind,source=$cache_dir/kanidm_tokens,target=/root/.cache/kanidm_tokens" \
    --mount "type=bind,source=$PWD/ci/logos,target=/logos,readonly" \
    -e KANIDM_URL=https://localhost:8443 \
    -e KANIDM_CA_PATH=/data/ca.pem \
    "$image" /sbin/kanidm "$@"
}

recover_password() {
  local output password
  output="$(docker exec "$container" /sbin/kanidmd scripting recover-account "$1" 2>&1)"
  password="$(printf '%s\n' "$output" |
    grep -E '^\{.*"' | tail -n 1 |
    jq -er '.output // .password // empty')"
  [[ -n "$password" ]] || { echo "Failed to recover fixture account" >&2; exit 1; }
  if [[ -n "${GITHUB_ACTIONS:-}" ]]; then
    printf '::add-mask::%s\n' "$password" >&2
  fi
  printf '%s' "$password"
}

# Domain configuration requires the built-in admin account, which is
# distinct from idm_admin (the account for person/group management).
domain_admin="admin@localhost"
domain_admin_password="$(recover_password admin)"
cli login -D "$domain_admin" --password "$domain_admin_password"

# Match the site identity shown in screenshots. Only the disposable display
# name changes; its DNS domain and authentication origin stay localhost.
cli system domain set-displayname "archaic.work" -D "$domain_admin"

admin_password="$(recover_password idm_admin)"
admin="idm_admin@localhost"
cli login -D "$admin" --password "$admin_password"

cli group create theme_apps -D "$admin"
cli person create theme_user "Theme Demo User" -D "$admin"
cli person update theme_user --mail theme.user@example.test -D "$admin"
cli group add-members theme_apps theme_user -D "$admin"
cli group add-members idm_ui_enable_experimental_features "$admin" -D "$admin"

# Keep the client images and destinations local to this disposable fixture.
seed_app() {
  local id="$1" label="$2" logo="${3:-}"
  cli system oauth2 create "$id" "$label" "https://$id.example.test" -D "$admin"
  if [[ -n "$logo" ]]; then
    cli system oauth2 set-image "$id" "/logos/$logo.svg" -D "$admin"
  fi
  cli system oauth2 update-scope-map "$id" theme_apps openid -D "$admin"
}

# Product · Variant. Leave the image unset for the two fallback cases.
seed_app walter Walter walter
seed_app kubernetes "Kubernetes · Troubleshooting"
seed_app woerk wörk woerk
seed_app changefold-operator "Changefold · Operator" changefold
seed_app ada Ada ada
seed_app grafana Grafana grafana
seed_app changefold-agent "Changefold · Agent" changefold
seed_app noforge "noforge · Git"
seed_app changefold-cli "Changefold · CLI" changefold
seed_app capsnitch-synthetic "Capsnitch · Synthetic Preview" capsnitch
seed_app capsnitch-ada "Capsnitch · Ada" capsnitch
seed_app capsnitch-platform "Capsnitch · Platform Tools" capsnitch
seed_app capsnitch-capsnitch "Capsnitch · Capsnitch" capsnitch
seed_app capsnitch-woerk "Capsnitch · w-rk" capsnitch
seed_app capsnitch-changefold "Capsnitch · Changefold" capsnitch
seed_app woerk-preview "wörk · Preview" woerk
seed_app glow Glow glow
seed_app glow-preview "Glow · Preview" glow
seed_app glow-chatgpt "Glow · ChatGPT" glow
seed_app walter-preview "Walter · Preview" walter

user_password="$(recover_password theme_user)"
if [[ -n "${GITHUB_ENV:-}" ]]; then
  {
    printf 'KANIDM_THEME_USER_PASSWORD=%s\n' "$user_password"
    printf 'KANIDM_THEME_ADMIN_PASSWORD=%s\n' "$admin_password"
  } >> "$GITHUB_ENV"
else
  mkdir -p .local
  chmod 700 .local
  printf 'export KANIDM_THEME_USER_PASSWORD=%q\nexport KANIDM_THEME_ADMIN_PASSWORD=%q\n' \
    "$user_password" "$admin_password" > .local/credentials.env
  chmod 600 .local/credentials.env
  echo "For local Playwright: source .local/credentials.env"
fi

echo "Seeded theme_user, theme_apps, 20 OAuth2 applications (18 custom images, 2 fallbacks), and the admin fixture"
