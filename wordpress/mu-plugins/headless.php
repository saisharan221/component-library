<?php
/**
 * Plugin Name: Headless (CompareComponents)
 * Description: WordPress is only the CMS. Front-end views 301 to the main site, the host is noindex, and content changes trigger a GitHub repository_dispatch so the site rebuilds.
 * Version:     1.0.0
 *
 * Configuration (setup.sh writes these; nothing is hard-coded here):
 *   - option `headless_site_url`     main site origin, e.g. https://ourdomain.com (from site.config.ts SITE_URL)
 *   - option `headless_github_repo`  owner/name (from site.config.ts GITHUB_REPO)
 *   - constant GH_DISPATCH_TOKEN     fine-grained token in wp-config.php; when absent, dispatch is skipped and logged
 * A constant HEADLESS_SITE_URL / HEADLESS_GITHUB_REPO in wp-config.php overrides the option.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

function headless_setting( $constant, $option ) {
	if ( defined( $constant ) && constant( $constant ) ) {
		return (string) constant( $constant );
	}
	return (string) get_option( $option, '' );
}

function headless_site_url() {
	return untrailingslashit( headless_setting( 'HEADLESS_SITE_URL', 'headless_site_url' ) );
}

/* 1) X-Robots-Tag: noindex on every response from the WordPress host
 *    (front end, REST, admin, feeds). */
function headless_send_noindex() {
	if ( ! headers_sent() ) {
		header( 'X-Robots-Tag: noindex, nofollow', true );
	}
}
if ( PHP_SAPI !== 'cli' ) {
	headless_send_noindex();
	add_action( 'send_headers', 'headless_send_noindex' );
	add_filter(
		'rest_post_dispatch',
		function ( $response ) {
			if ( $response instanceof WP_HTTP_Response ) {
				$response->header( 'X-Robots-Tag', 'noindex, nofollow' );
			}
			return $response;
		}
	);
}

/* 2) Front-end views 301 to the same path on the main site.
 *    template_redirect only runs for theme views, so REST, admin, login, cron
 *    and wp-content files are untouched. Previews and robots.txt stay on WordPress. */
add_action(
	'template_redirect',
	function () {
		$site = headless_site_url();
		if ( '' === $site || is_preview() || is_robots() || is_customize_preview() ) {
			return;
		}
		if ( is_singular() ) {
			$path = wp_make_link_relative( get_permalink() );
		} else {
			$path = isset( $_SERVER['REQUEST_URI'] ) ? wp_unslash( $_SERVER['REQUEST_URI'] ) : '/';
		}
		if ( '' === $path || '/' !== $path[0] ) {
			$path = '/' . $path;
		}
		// The site uses no trailing slash (Astro trailingSlash: "never"), so redirect straight to the
		// canonical form instead of a second hop: /blog/post/ -> /blog/post (query kept).
		$parts = explode( '?', $path, 2 );
		$clean = '/' === $parts[0] ? '/' : untrailingslashit( $parts[0] );
		$path  = $clean . ( isset( $parts[1] ) && '' !== $parts[1] ? '?' . $parts[1] : '' );
		headless_send_noindex();
		// wp_redirect, not wp_safe_redirect: the target is another host by design.
		wp_redirect( $site . $path, 301, 'Headless' );
		exit;
	},
	0
);

/* 3) On publish, update or trash: POST repository_dispatch (wp-content-changed),
 *    only when GH_DISPATCH_TOKEN is defined. Otherwise log "dispatch skipped". */
function headless_dispatch( $reason, $post ) {
	static $sent = false;
	if ( $sent ) {
		return; // one dispatch per request is enough to trigger a rebuild
	}
	$sent = true;

	$context = sprintf( '%s post %d (%s)', $reason, $post->ID, $post->post_name );
	$token   = defined( 'GH_DISPATCH_TOKEN' ) ? (string) GH_DISPATCH_TOKEN : '';
	$repo    = headless_setting( 'HEADLESS_GITHUB_REPO', 'headless_github_repo' );
	if ( '' === $token || '' === $repo ) {
		error_log( '[headless] dispatch skipped: ' . ( '' === $token ? 'GH_DISPATCH_TOKEN not defined' : 'no GitHub repo configured' ) . '; ' . $context );
		return;
	}

	$response = wp_remote_post(
		'https://api.github.com/repos/' . $repo . '/dispatches',
		array(
			'timeout'  => 5,
			'blocking' => true,
			'headers'  => array(
				'Accept'               => 'application/vnd.github+json',
				'Authorization'        => 'Bearer ' . $token,
				'X-GitHub-Api-Version' => '2022-11-28',
				'Content-Type'         => 'application/json',
				'User-Agent'           => 'headless-wordpress',
			),
			'body'     => wp_json_encode(
				array(
					'event_type'     => 'wp-content-changed',
					'client_payload' => array(
						'reason' => $reason,
						'id'     => $post->ID,
						'slug'   => $post->post_name,
					),
				)
			),
		)
	);
	if ( is_wp_error( $response ) ) {
		error_log( '[headless] dispatch failed: ' . $response->get_error_message() . '; ' . $context );
	} else {
		error_log( '[headless] dispatch sent (HTTP ' . wp_remote_retrieve_response_code( $response ) . '); ' . $context );
	}
}

add_action(
	'transition_post_status',
	function ( $new_status, $old_status, $post ) {
		if ( ! in_array( $post->post_type, array( 'post', 'page' ), true ) ) {
			return;
		}
		if ( wp_is_post_revision( $post ) || wp_is_post_autosave( $post ) ) {
			return;
		}
		if ( 'publish' === $new_status ) {
			headless_dispatch( 'publish' === $old_status ? 'update' : 'publish', $post );
		} elseif ( 'publish' === $old_status ) {
			headless_dispatch( 'trash' === $new_status ? 'trash' : 'unpublish', $post );
		}
	},
	10,
	3
);

/* Small hardening for a CMS-only host. */
add_filter( 'xmlrpc_enabled', '__return_false' );
