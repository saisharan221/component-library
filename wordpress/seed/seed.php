<?php
/**
 * Seed the blog posts from /seed/posts.json (built by build-seed.mjs). Idempotent:
 * posts are matched by slug and only rewritten when their seed content changes.
 * Run through wp-cli: wp eval-file /seed/seed.php
 */

if ( ! defined( 'WP_CLI' ) ) {
	exit( 1 );
}

require_once ABSPATH . 'wp-admin/includes/image.php';
require_once ABSPATH . 'wp-admin/includes/file.php';
require_once ABSPATH . 'wp-admin/includes/media.php';

$seed_dir = '/seed';
$data     = json_decode( (string) file_get_contents( $seed_dir . '/posts.json' ), true );
if ( ! is_array( $data ) || empty( $data['posts'] ) ) {
	WP_CLI::error( 'posts.json missing or empty; run node wordpress/seed/build-seed.mjs' );
}

$admin = get_users( array( 'role' => 'administrator', 'number' => 1, 'fields' => 'ID' ) );
$admin = (int) ( $admin[0] ?? 1 );

// Meta keys the seed manages; keys absent from a post's seed are removed.
$managed_meta = array(
	'_yoast_wpseo_title',
	'_yoast_wpseo_metadesc',
	'_videntic_seo_title',
	'_videntic_meta_description',
	'_videntic_head_html',
	'_videntic_json_ld',
	'_videntic_schema_json',
);

/** Import a seed image once; later runs find it by its _seed_image meta. */
function seed_attachment( $seed_dir, $file, $alt, $post_id ) {
	$hash     = md5_file( $seed_dir . '/images/' . $file );
	$existing = get_posts(
		array(
			'post_type'   => 'attachment',
			'post_status' => 'inherit',
			'meta_key'    => '_seed_image',
			'meta_value'  => $file,
			'fields'      => 'ids',
			'numberposts' => 1,
		)
	);
	if ( $existing && get_post_meta( $existing[0], '_seed_image_hash', true ) === $hash ) {
		update_post_meta( $existing[0], '_wp_attachment_image_alt', $alt );
		return (int) $existing[0];
	}
	if ( $existing ) {
		wp_delete_attachment( $existing[0], true ); // the card changed: replace it
	}
	$tmp = wp_tempnam( $file );
	copy( $seed_dir . '/images/' . $file, $tmp );
	$id = media_handle_sideload( array( 'name' => $file, 'tmp_name' => $tmp ), $post_id, $alt );
	if ( is_wp_error( $id ) ) {
		WP_CLI::warning( "image $file: " . $id->get_error_message() );
		return 0;
	}
	update_post_meta( $id, '_seed_image', $file );
	update_post_meta( $id, '_seed_image_hash', $hash );
	update_post_meta( $id, '_wp_attachment_image_alt', $alt );
	return (int) $id;
}

foreach ( $data['posts'] as $p ) {
	$hash = md5( wp_json_encode( $p ) . md5_file( $seed_dir . '/images/' . $p['image']['file'] ) );
	$cat  = term_exists( $p['category'], 'category' );
	if ( ! $cat ) {
		$cat = wp_insert_term( $p['category'], 'category' );
	}
	$cat_id = (int) ( is_array( $cat ) ? $cat['term_id'] : $cat );

	$found = get_posts(
		array(
			'name'        => $p['slug'],
			'post_type'   => 'post',
			'post_status' => array( 'publish', 'draft', 'pending', 'private', 'future', 'trash' ),
			'numberposts' => 1,
		)
	);
	$id = $found ? (int) $found[0]->ID : 0;

	if ( $id && get_post_meta( $id, '_seed_hash', true ) === $hash && 'publish' === get_post_status( $id ) ) {
		WP_CLI::log( "unchanged  {$p['slug']} (#$id)" );
		continue;
	}

	$postarr = array(
		'ID'            => $id,
		'post_type'     => 'post',
		'post_status'   => 'publish',
		'post_author'   => $admin,
		'post_name'     => $p['slug'],
		'post_title'    => $p['title'],
		'post_excerpt'  => $p['excerpt'],
		'post_content'  => $p['content'],
		'post_date'     => $p['date'],
		'post_category' => array( $cat_id ),
	);
	$id = $id ? wp_update_post( wp_slash( $postarr ), true ) : wp_insert_post( wp_slash( $postarr ), true );
	if ( is_wp_error( $id ) ) {
		WP_CLI::error( $p['slug'] . ': ' . $id->get_error_message() );
	}

	foreach ( $managed_meta as $key ) {
		if ( isset( $p['meta'][ $key ] ) ) {
			update_post_meta( $id, $key, wp_slash( $p['meta'][ $key ] ) );
		} else {
			delete_post_meta( $id, $key );
		}
	}

	$thumb = seed_attachment( $seed_dir, $p['image']['file'], $p['image']['alt'], $id );
	if ( $thumb ) {
		set_post_thumbnail( $id, $thumb );
	}
	update_post_meta( $id, '_seed_hash', $hash );
	WP_CLI::log( ( $found ? 'updated    ' : 'created    ' ) . "{$p['slug']} (#$id)" );
}

// Category used by the REST-published 4th post (publish-test-post.mjs); Authors cannot create terms.
if ( ! term_exists( 'Guides', 'category' ) ) {
	wp_insert_term( 'Guides', 'category' );
}

// The default "Hello world!" post is not part of the blog.
$hello = get_posts( array( 'name' => 'hello-world', 'post_type' => 'post', 'numberposts' => 1 ) );
if ( $hello ) {
	wp_delete_post( $hello[0]->ID, true );
	WP_CLI::log( 'removed    hello-world' );
}
WP_CLI::success( 'seed complete' );
