#!/usr/bin/env bash
# Install, configure and seed the local headless WordPress (spec 08.2). Idempotent.
#   pnpm wp:up && ./wordpress/setup.sh
# Reads WP_ADMIN_USER / WP_ADMIN_PASSWORD from the repo-root .env and writes
# site-reader's (and videntic's) application passwords back into it.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
COMPOSE=(docker compose --progress quiet -f "$ROOT/wordpress/docker-compose.yml")
ENV_FILE="$ROOT/.env"
CONNECTOR_SRC="${VIDENTIC_CONNECTOR_SRC:-$HOME/Videntic/videntic/apps/agent-worker/wordpress-connector/videntic-seo-connector}"

log() { printf '[wp-setup] %s\n' "$*"; }
die() { printf '[wp-setup] ERROR: %s\n' "$*" >&2; exit 1; }

# --- .env (KEY=VALUE lines only; never echoed) -----------------------------
env_get() { [ -f "$ENV_FILE" ] && grep -E "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2- || true; }
env_set() {
  local key="$1" value="$2" tmp
  touch "$ENV_FILE"
  tmp="$(mktemp)"
  grep -vE "^$key=" "$ENV_FILE" > "$tmp" || true
  printf '%s=%s\n' "$key" "$value" >> "$tmp"
  cat "$tmp" > "$ENV_FILE" && rm -f "$tmp"
}

WP_ADMIN_USER="${WP_ADMIN_USER:-$(env_get WP_ADMIN_USER)}"
WP_ADMIN_PASSWORD="${WP_ADMIN_PASSWORD:-$(env_get WP_ADMIN_PASSWORD)}"
GH_DISPATCH_TOKEN="${GH_DISPATCH_TOKEN:-$(env_get GH_DISPATCH_TOKEN)}"
[ -n "$WP_ADMIN_USER" ] && [ -n "$WP_ADMIN_PASSWORD" ] || die "WP_ADMIN_USER and WP_ADMIN_PASSWORD must be set in $ENV_FILE"

# --- config from site.config.ts (the single source of URLs and names) -------
read_config() {
  (cd "$ROOT" && node --no-warnings -e '
    import("./site.config.ts").then((c) => {
      for (const k of ["SITE_NAME", "SITE_URL", "WP_API_URL", "GITHUB_REPO"]) console.log(k + "=" + c[k]);
    });')
}
while IFS='=' read -r k v; do
  case "$k" in SITE_NAME|SITE_URL|WP_API_URL|GITHUB_REPO) printf -v "CFG_$k" '%s' "$v" ;; esac
done < <(read_config)
[ -n "${CFG_WP_API_URL:-}" ] || die "could not read site.config.ts"
export WP_PORT="${WP_PORT:-$(node -e 'const u=new URL(process.argv[1]);console.log(u.port||80)' "$CFG_WP_API_URL")}"
log "WordPress $CFG_WP_API_URL -> redirects to $CFG_SITE_URL"

wp() { "${COMPOSE[@]}" run --rm -T wpcli wp "$@" 2> >(grep -v "^ Container " >&2); }

# --- 1) containers up, database reachable ----------------------------------
"${COMPOSE[@]}" up -d --wait db wordpress >/dev/null
for i in $(seq 1 60); do
  if "${COMPOSE[@]}" exec -T wordpress test -f /var/www/html/wp-config.php 2>/dev/null; then break; fi
  [ "$i" = 60 ] && die "wordpress container never wrote wp-config.php"
  sleep 2
done

# --- 2) core install --------------------------------------------------------
if wp core is-installed >/dev/null 2>&1; then
  log "core already installed"
else
  log "installing WordPress core"
  wp core install --url="$CFG_WP_API_URL" --title="$CFG_SITE_NAME CMS" \
    --admin_user="$WP_ADMIN_USER" --admin_password="$WP_ADMIN_PASSWORD" \
    --admin_email="admin@example.invalid" --skip-email >/dev/null
fi
# Keep the admin password in step with .env (no-op when unchanged).
wp user update "$WP_ADMIN_USER" --user_pass="$WP_ADMIN_PASSWORD" --skip-email >/dev/null
wp option update home "$CFG_WP_API_URL" >/dev/null
wp option update siteurl "$CFG_WP_API_URL" >/dev/null
wp option update blogname "$CFG_SITE_NAME" >/dev/null
wp option update headless_site_url "$CFG_SITE_URL" >/dev/null
wp option update headless_github_repo "$CFG_GITHUB_REPO" >/dev/null
wp option update blog_public 0 >/dev/null

# --- 3) permalinks ----------------------------------------------------------
wp rewrite structure '/blog/%postname%/' >/dev/null
wp rewrite flush >/dev/null
log "permalinks /blog/%postname%/"

# --- 4) GH_DISPATCH_TOKEN lives in wp-config.php only when set --------------
if [ -n "$GH_DISPATCH_TOKEN" ]; then
  wp config set GH_DISPATCH_TOKEN "$GH_DISPATCH_TOKEN" --type=constant --quiet >/dev/null
  log "GH_DISPATCH_TOKEN set in wp-config.php"
else
  wp config delete GH_DISPATCH_TOKEN --type=constant --quiet >/dev/null 2>&1 || true
  log "GH_DISPATCH_TOKEN not set: content changes will log 'dispatch skipped'"
fi

# --- 5) plugins: Yoast SEO + Videntic connector -----------------------------
wp plugin is-installed wordpress-seo || wp plugin install wordpress-seo --quiet >/dev/null
wp plugin is-active wordpress-seo || wp plugin activate wordpress-seo --quiet >/dev/null
log "Yoast SEO active ($(wp plugin get wordpress-seo --field=version))"

if [ -f "$CONNECTOR_SRC/videntic-seo-connector.php" ]; then
  # Copy (never edit) the connector from Videntic's repo into the container.
  "${COMPOSE[@]}" exec -T -u root wordpress rm -rf /var/www/html/wp-content/plugins/videntic-seo-connector
  "${COMPOSE[@]}" cp "$CONNECTOR_SRC" wordpress:/var/www/html/wp-content/plugins/videntic-seo-connector >/dev/null
  "${COMPOSE[@]}" exec -T -u root wordpress chown -R 33:33 /var/www/html/wp-content/plugins/videntic-seo-connector
  wp plugin is-active videntic-seo-connector || wp plugin activate videntic-seo-connector --quiet >/dev/null
  log "Videntic SEO Connector active ($(wp plugin get videntic-seo-connector --field=version))"
else
  log "WARNING: Videntic connector not found at $CONNECTOR_SRC; skipped (set VIDENTIC_CONNECTOR_SRC)"
fi

# --- 6) must-use plugin (bind-mounted from wordpress/mu-plugins) ------------
[ "$(wp eval 'echo function_exists("headless_dispatch") ? "yes" : "no";')" = yes ] \
  || die "mu-plugin headless.php is not loaded"
log "mu-plugin headless.php loaded"

# --- 7) users ---------------------------------------------------------------
ensure_user() { # login role
  if wp user get "$1" --field=ID >/dev/null 2>&1; then
    wp user set-role "$1" "$2" >/dev/null
  else
    wp user create "$1" "$1@example.invalid" --role="$2" --user_pass="$(openssl rand -hex 24)" --porcelain >/dev/null
  fi
}
ensure_user videntic author
ensure_user site-reader editor
log "users: videntic (author), site-reader (editor)"

# Application password: keep the one in .env if it still authenticates, else issue a new one.
app_password_ok() { # login password
  [ -n "$2" ] && [ "$(curl -s -o /dev/null -w '%{http_code}' -u "$1:$2" "$CFG_WP_API_URL/wp-json/wp/v2/users/me?context=edit")" = 200 ]
}
ensure_app_password() { # login app-name env-user-key env-pass-key
  local login="$1" name="$2" ukey="$3" pkey="$4" current
  current="$(env_get "$pkey")"
  if app_password_ok "$login" "$current"; then
    log "$login application password in .env still valid"
    return
  fi
  for uuid in $(wp user application-password list "$login" --name="$name" --field=uuid 2>/dev/null); do
    wp user application-password delete "$login" "$uuid" >/dev/null
  done
  current="$(wp user application-password create "$login" "$name" --porcelain)"
  env_set "$ukey" "$login"
  env_set "$pkey" "$current"
  app_password_ok "$login" "$current" || die "new application password for $login does not authenticate"
  log "$login application password written to .env ($pkey)"
}
ensure_app_password site-reader astro-loader WP_READ_USER WP_READ_APP_PASSWORD
ensure_app_password videntic videntic-local WP_VIDENTIC_USER WP_VIDENTIC_APP_PASSWORD

# --- 8) seed posts ----------------------------------------------------------
wp eval-file /seed/seed.php
log "done. Admin: $CFG_WP_API_URL/wp-admin/"
