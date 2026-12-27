using System.Net.Http.Headers;
using System.Text.Json.Nodes;
using Kortexio.CodeForge.Harness;
using Xunit;

namespace Kortexio.CodeForge.Harness.Tests;

public class LiveTests
{
    [Fact]
    public async Task LiveChatWritesMarkerWhenEnabled()
    {
        if (Environment.GetEnvironmentVariable("CODEFORGE_LIVE") != "1") return;
        var baseUrl = (Environment.GetEnvironmentVariable("CODEFORGE_TEST_BASE_URL") ?? "https://server.kortexio.io/v1").TrimEnd('/');
        var model = Environment.GetEnvironmentVariable("CODEFORGE_TEST_MODEL") ?? "qwen4-35b-a3b-gsq-rco-iq3_xxs";
        var key = Environment.GetEnvironmentVariable("CODEFORGE_API_KEY") ?? "";
        if (string.IsNullOrWhiteSpace(key))
        {
            try { key = new Settings().ActiveLlm()["apiKey"]?.GetValue<string>() ?? ""; }
            catch { key = ""; }
        }
        using var http = new HttpClient();
        if (!string.IsNullOrWhiteSpace(key))
        {
            http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", key);
        }
        try
        {
            var probe = await http.GetAsync(baseUrl + "/models");
            if ((int)probe.StatusCode is 401 or 403)
            {
                Assert.Fail("NotRun: missing CODEFORGE_API_KEY and SDK vault key");
            }
            if (!probe.IsSuccessStatusCode)
            {
                Assert.Fail($"NotRun: live server HTTP {(int)probe.StatusCode}");
            }
        }
        catch (Exception ex)
        {
            Assert.Fail($"NotRun: live server unreachable ({ex.Message})");
        }
        var home = Path.Combine(Path.GetTempPath(), "cf-live-dn-home-" + Guid.NewGuid().ToString("n"));
        var workspace = Path.Combine(Path.GetTempPath(), "cf-live-dn-ws-" + Guid.NewGuid().ToString("n"));
        Directory.CreateDirectory(home);
        Directory.CreateDirectory(workspace);
        Environment.SetEnvironmentVariable("CODEFORGE_HOME", home);
        StateDb.Close();
        const string marker = "LIVE_MARKER_DN";
        var session = new ChatSession(
            workspace,
            new JsonObject { ["baseUrl"] = baseUrl, ["model"] = model, ["apiKey"] = key, ["provider"] = "openai" },
            home,
            connectMcp: false,
            maxSteps: 12,
            hardCap: 24);
        session.Open();
        await session.Send($"Create a file named marker.txt whose entire contents are exactly {marker}");
        var written = Path.Combine(workspace, "marker.txt");
        Assert.True(File.Exists(written));
        Assert.Contains(marker, File.ReadAllText(written));
        var second = await session.Send("What marker did you write? Reply with the marker text.");
        Assert.Contains(marker, second["reply"]?.GetValue<string>() ?? "");
        session.Close();
    }
}
