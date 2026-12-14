#include <gtk/gtk.h>
#include <glib/gstdio.h>
#include <webkit2/webkit2.h>
#include <libsoup/soup.h>
#include <string.h>
#include <stdio.h>

typedef struct {
    char *root, *prefix, *origin, *host, *launch;
    GHashTable *assets;
    gboolean testing;
    int status;
} Viewer;

static void reply(SoupServerMessage *msg, int status, const char *mime, gchar *contents, gsize size) {
    soup_server_message_set_status(msg, status, NULL);
    if (contents) soup_server_message_set_response(msg, mime, SOUP_MEMORY_TAKE, contents, size);
}

// No user-provided path is resolved from a request. The path component before
// each resource is a new unguessable capability for this one window.
static void serve(SoupServer *server, SoupServerMessage *msg, const char *path, GHashTable *query, gpointer data) {
    Viewer *v = data;
    SoupMessageHeaders *in = soup_server_message_get_request_headers(msg);
    SoupMessageHeaders *out = soup_server_message_get_response_headers(msg);
    soup_message_headers_replace(out, "Cache-Control", "no-store");
    soup_message_headers_replace(out, "Referrer-Policy", "no-referrer");
    soup_message_headers_replace(out, "X-Content-Type-Options", "nosniff");
    soup_message_headers_replace(out, "Cross-Origin-Resource-Policy", "same-origin");
    if (g_strcmp0(soup_message_headers_get_one(in, "Host"), v->host) ||
        g_strcmp0(soup_server_message_get_method(msg), "GET") || !g_str_has_prefix(path, v->prefix)) {
        reply(msg, 404, NULL, NULL, 0);
        return;
    }
    const char *name = path + strlen(v->prefix);
    const char *mime = g_hash_table_lookup(v->assets, name);
    g_autofree gchar *file = NULL;
    if (!strcmp(name, "_launch")) {
        if (!v->launch) { reply(msg, 204, NULL, NULL, 0); return; }
        file = g_steal_pointer(&v->launch);
        GStatBuf info;
        if (g_stat(file, &info) || !S_ISREG(info.st_mode) || info.st_size > 128 * 1024 * 1024) {
            reply(msg, 400, NULL, NULL, 0);
            return;
        }
        g_autofree char *base = g_filename_display_basename(file);
        g_autofree char *escaped = g_uri_escape_string(base, NULL, FALSE);
        soup_message_headers_replace(out, "X-File-Name", escaped);
        mime = "application/octet-stream";
    } else if (mime) file = g_build_filename(v->root, "dist", name, NULL);
    gchar *bytes = NULL;
    gsize length = 0;
    if (file && g_file_get_contents(file, &bytes, &length, NULL))
        reply(msg, 200, mime, bytes, length);
    else reply(msg, 404, NULL, NULL, 0);
}

static gboolean policy(WebKitWebView *view, WebKitPolicyDecision *decision,
                       WebKitPolicyDecisionType type, gpointer data) {
    Viewer *v = data;
    if (type == WEBKIT_POLICY_DECISION_TYPE_RESPONSE) return FALSE;
    if (type == WEBKIT_POLICY_DECISION_TYPE_NAVIGATION_ACTION) {
        WebKitNavigationAction *action = webkit_navigation_policy_decision_get_navigation_action(
            WEBKIT_NAVIGATION_POLICY_DECISION(decision));
        const char *uri = webkit_uri_request_get_uri(webkit_navigation_action_get_request(action));
        if (g_str_has_prefix(uri, v->origin) || !strcmp(uri, "about:blank")) return FALSE;
    }
    webkit_policy_decision_ignore(decision);
    return TRUE;
}

static gboolean deny(WebKitWebView *view, WebKitPermissionRequest *request, gpointer data) {
    webkit_permission_request_deny(request);
    return TRUE;
}

static void title(WebKitWebView *view, GParamSpec *property, gpointer data) {
    Viewer *v = data;
    const char *text = webkit_web_view_get_title(view);
    if (!text || !v->testing) return;
    g_print("%s\n", text);
    if (g_str_has_prefix(text, "AFV PASS ") || g_str_has_prefix(text, "AFV FAIL ")) {
        v->status = g_str_has_prefix(text, "AFV PASS ") ? 0 : 1;
        gtk_main_quit();
    }
}

int main(int argc, char **argv) {
    Viewer v = {0};
    v.testing = !g_strcmp0(g_getenv("AFV_SELF_TEST"), "1");
    v.status = v.testing ? 1 : 0;
    if (argc > 1) v.launch = g_strdup(argv[1]);
    gtk_init(NULL, NULL);
    g_autofree char *exe = g_file_read_link("/proc/self/exe", NULL);
    if (!exe) return 1;
    v.root = g_path_get_dirname(exe);
    g_autofree char *manifest = g_build_filename(v.root, "assets.tsv", NULL);
    g_autofree char *content = NULL;
    if (!g_file_get_contents(manifest, &content, NULL, NULL)) {
        g_printerr("assets.tsv が見つかりません。フォルダーをすべて展開してください。\n");
        return 1;
    }
    v.assets = g_hash_table_new(g_str_hash, g_str_equal);
    g_auto(GStrv) rows = g_strsplit(content, "\n", -1);
    for (char **row = rows; *row; row++) {
        char *separator = strchr(*row, '\t');
        if (separator) {
            *separator = 0;
            g_hash_table_insert(v.assets, *row, separator + 1);
        }
    }
    g_autoptr(SoupServer) server = soup_server_new(NULL, NULL);
    g_autofree char *uuid = g_uuid_string_random();
    v.prefix = g_strdup_printf("/%s/", uuid);
    soup_server_add_handler(server, NULL, serve, &v, NULL);
    g_autoptr(GError) error = NULL;
    if (!soup_server_listen_local(server, 0, SOUP_SERVER_LISTEN_IPV4_ONLY, &error)) {
        g_printerr("%s\n", error->message);
        return 1;
    }
    GSList *uris = soup_server_get_uris(server);
    v.host = g_strdup_printf("127.0.0.1:%d", g_uri_get_port(uris->data));
    g_slist_free_full(uris, (GDestroyNotify)g_uri_unref);
    v.origin = g_strdup_printf("http://%s%s", v.host, v.prefix);
    g_autofree char *home = g_strconcat(v.origin, "index.html", NULL);
    GtkWidget *window = gtk_window_new(GTK_WINDOW_TOPLEVEL);
    gtk_window_set_title(GTK_WINDOW(window), "all-file-viewer");
    gtk_window_set_default_size(GTK_WINDOW(window), 1130, 840);
    gtk_widget_set_size_request(window, 430, 520);
    g_autofree char *icon = g_build_filename(v.root, "dist", "icon.png", NULL);
    gtk_window_set_icon_from_file(GTK_WINDOW(window), icon, NULL);
    g_autoptr(WebKitWebContext) context = webkit_web_context_new_ephemeral();
    webkit_web_context_set_sandbox_enabled(context, TRUE);
    WebKitWebView *web = WEBKIT_WEB_VIEW(webkit_web_view_new_with_context(context));
    WebKitSettings *settings = webkit_web_view_get_settings(web);
    webkit_settings_set_allow_file_access_from_file_urls(settings, FALSE);
    webkit_settings_set_allow_universal_access_from_file_urls(settings, FALSE);
    webkit_settings_set_enable_page_cache(settings, FALSE);
    webkit_settings_set_enable_write_console_messages_to_stdout(settings, v.testing);
    g_signal_connect(web, "decide-policy", G_CALLBACK(policy), &v);
    g_signal_connect(web, "permission-request", G_CALLBACK(deny), NULL);
    g_signal_connect(web, "notify::title", G_CALLBACK(title), &v);
    g_signal_connect(window, "destroy", G_CALLBACK(gtk_main_quit), NULL);
    gtk_container_add(GTK_CONTAINER(window), GTK_WIDGET(web));
    gtk_widget_show_all(window);
    webkit_web_view_load_uri(web, home);
    gtk_main();
    soup_server_disconnect(server);
    g_free(v.root);
    g_free(v.prefix);
    g_free(v.origin);
    g_free(v.host);
    g_free(v.launch);
    g_hash_table_destroy(v.assets);
    return v.status;
}
