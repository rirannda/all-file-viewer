using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

sealed class Viewer : Form
{
    const string Origin = "https://viewer.invalid/";
    const int MaxFile = 128 * 1024 * 1024;
    readonly WebView2 view = new WebView2();
    readonly string root = AppDomain.CurrentDomain.BaseDirectory;
    readonly Dictionary<string, string> resources = new Dictionary<string, string>(StringComparer.Ordinal);
    readonly bool testing = Environment.GetEnvironmentVariable("AFV_SELF_TEST") == "1";
    string launch;

    [STAThread]
    static int Main(string[] args)
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        var window = new Viewer();
        window.launch = args.Length > 0 ? args[0] : null;
        Environment.ExitCode = window.testing ? 1 : 0;
        Application.Run(window);
        return Environment.ExitCode;
    }

    Viewer()
    {
        Text = "all-file-viewer";
        ClientSize = new Size(1130, 840);
        MinimumSize = new Size(430, 520);
        StartPosition = FormStartPosition.CenterScreen;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        view.Dock = DockStyle.Fill;
        Controls.Add(view);
        Shown += Start;
    }

    void Report(string status)
    {
        if (!testing) return;
        File.AppendAllText(Path.Combine(root, "test.log"), status + Environment.NewLine);
        if (status.StartsWith("AFV PASS ") || status.StartsWith("AFV FAIL "))
        {
            Environment.ExitCode = status.StartsWith("AFV PASS ") ? 0 : 1;
            BeginInvoke(new Action(Close));
        }
    }

    async void Start(object sender, EventArgs args)
    {
        try
        {
            foreach (var row in File.ReadLines(Path.Combine(root, "assets.tsv")))
            {
                var pair = row.Split('\t');
                resources.Add(pair[0], pair[1]);
            }
            string profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                                          "all-file-viewer", "WebView2");
            var env = await CoreWebView2Environment.CreateAsync(null, profile);
            await view.EnsureCoreWebView2Async(env);
            var core = view.CoreWebView2;
            core.Settings.AreHostObjectsAllowed = false;
            core.Settings.IsWebMessageEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.IsGeneralAutofillEnabled = false;
            core.Settings.IsPasswordAutosaveEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            view.AllowExternalDrop = true;
            core.PermissionRequested += (s, e) => e.State = CoreWebView2PermissionState.Deny;
            core.NewWindowRequested += (s, e) => e.Handled = true;
            core.LaunchingExternalUriScheme += (s, e) => e.Cancel = true;
            core.DownloadStarting += (s, e) => e.Cancel = true;
            core.NavigationStarting += (s, e) => e.Cancel = e.Uri != Origin + "index.html";
            core.FrameNavigationStarting += (s, e) => e.Cancel =
                e.Uri != "about:blank" && !e.Uri.StartsWith(Origin + "preview/", StringComparison.Ordinal);
            core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All,
                CoreWebView2WebResourceRequestSourceKinds.All);
            core.WebResourceRequested += Request;
            core.DocumentTitleChanged += (s, e) => Report(core.DocumentTitle);
            core.ProcessFailed += (s, e) => Report("AFV FAIL " + e.ProcessFailedKind);
            Report("WebView2 " + env.BrowserVersionString);
            core.Navigate(Origin + "index.html");
        }
        catch (Exception ex)
        {
            if (testing) Report("AFV FAIL " + ex);
            else
            {
                MessageBox.Show("Microsoft Edge WebView2 Runtime と配布フォルダーを確認してください。\n" + ex.Message,
                                Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
                Environment.ExitCode = 1;
                Close();
            }
        }
    }

    // Only listed application assets and the single startup argument can be read.
    // No arbitrary filesystem path, server port or JavaScript bridge is exposed.
    void Request(object sender, CoreWebView2WebResourceRequestedEventArgs e)
    {
        var env = view.CoreWebView2.Environment;
        var uri = e.Request.Uri;
        if (uri.StartsWith("blob:") || uri.StartsWith("data:")) return;
        const string policy = "X-Content-Type-Options: nosniff\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer";
        if (e.Request.Method == "GET" && uri.StartsWith(Origin, StringComparison.Ordinal))
        {
            string name = Uri.UnescapeDataString(new Uri(uri).AbsolutePath.Substring(1));
            string type;
            if (name == "_launch" && launch == null)
            {
                e.Response = env.CreateWebResourceResponse(null, 204, "No Content", policy);
                return;
            }
            try
            {
                if (name == "_launch")
                {
                    string path = launch;
                    launch = null;
                    if (Path.IsPathRooted(path) && Path.GetFullPath(path).StartsWith(@"\\"))
                        throw new IOException();
                    using (var file = File.OpenRead(path))
                    {
                        if (file.Length > MaxFile) throw new IOException();
                        var data = new MemoryStream((int)file.Length);
                        file.CopyTo(data);
                        data.Position = 0;
                        e.Response = env.CreateWebResourceResponse(data, 200, "OK",
                            policy + "\r\nContent-Type: application/octet-stream\r\nX-File-Name: " +
                            Uri.EscapeDataString(Path.GetFileName(path)));
                        return;
                    }
                }
                if (resources.TryGetValue(name, out type))
                {
                    var file = File.OpenRead(Path.Combine(root, "dist", name));
                    e.Response = env.CreateWebResourceResponse(file, 200, "OK", policy + "\r\nContent-Type: " + type);
                    return;
                }
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
            catch (ArgumentException) { }
            catch (NotSupportedException) { }
        }
        e.Response = env.CreateWebResourceResponse(null, 404, "Not Found", policy);
    }
}
