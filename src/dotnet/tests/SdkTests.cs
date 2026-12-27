using System.Diagnostics;
using System.Net;
using System.Text;
using System.Text.Json.Nodes;
using Kortexio.CodeForge.Harness;
using Xunit;

namespace Kortexio.CodeForge.Harness.Tests;

public class SdkTests : IDisposable
{
    private readonly string _root;
    private readonly string _home;
    private readonly string _workspace;

    public SdkTests()
    {
        _root = Path.Combine(Path.GetTempPath(), "cf-dotnet-" + Guid.NewGuid().ToString("n"));
        _home = Path.Combine(_root, "home");
        _workspace = Path.Combine(_root, "ws");
        Directory.CreateDirectory(Path.Combine(_home, "ai"));
        Directory.CreateDirectory(_workspace);
        File.WriteAllText(Path.Combine(_workspace, "hello.txt"), "Hello, World!\n");
        File.WriteAllText(Path.Combine(_home, "ai", "settings.json"), """
            {"servers":[{"id":"scripted","name":"Scripted","kind":"openai","baseUrl":"http://127.0.0.1:9/v1","models":["scripted-model"],"enabled":true}],"activeServerId":"scripted","activeModel":"scripted-model","mcpServers":[]}
            """);
        Environment.SetEnvironmentVariable("CODEFORGE_HOME", _home);
        StateDb.Close();
    }

    public void Dispose()
    {
        StateDb.Close();
        try { Directory.Delete(_root, true); } catch { /* temp */ }
    }

    [Fact]
    public void SettingsRoundTripKeepsKeyInVault()
    {
        var settings = new Settings();
        settings.Open();
        settings.Save(JsonNode.Parse("""
            {"servers":[{"id":"scripted","name":"Scripted","kind":"openai","baseUrl":"http://127.0.0.1:9/v1","models":["scripted-model"],"enabled":true,"apiKey":"vault-secret-key"}],"activeServerId":"scripted","activeModel":"scripted-model","mcpServers":[]}
            """) as JsonObject ?? new JsonObject());
        var disk = File.ReadAllText(Path.Combine(_home, "ai", "settings.json"));
        Assert.DoesNotContain("vault-secret-key", disk);
        var secrets = File.ReadAllText(Path.Combine(_home, "ai", "secrets.json"));
        Assert.Contains("vault-secret-key", secrets);
        Assert.Equal("vault-secret-key", new Settings().ActiveLlm()["apiKey"]!.GetValue<string>());
    }

    [Fact]
    public async Task WriteAndHistory()
    {
        var rounds = 0;
        using var model = ScriptedModel.Start(body =>
        {
            rounds++;
            if (rounds == 1) return Tool("write", new JsonObject { ["path"] = "out.txt", ["content"] = "from dotnet\n" });
            if (rounds == 2)
            {
                return new JsonObject
                {
                    ["tool_calls"] = new JsonArray
                    {
                        new JsonObject { ["name"] = "set_verify_command", ["arguments"] = new JsonObject { ["none"] = "plain directory" } },
                        new JsonObject { ["name"] = "submit_and_exit", ["arguments"] = new JsonObject { ["summary"] = "wrote out.txt", ["verified"] = true } },
                    },
                };
            }
            Assert.Contains("Write out.txt", body.ToJsonString());
            return Reply("history ok");
        });
        var session = new ChatSession(_workspace, Llm(model.BaseUrl), _home, connectMcp: false);
        session.Open();
        var first = await session.Send("Write out.txt with from dotnet");
        Assert.Equal("from dotnet\n", File.ReadAllText(Path.Combine(_workspace, "out.txt")));
        var second = await session.Send("What did we write?");
        Assert.Equal(first["sessionId"]!.GetValue<string>(), second["sessionId"]!.GetValue<string>());
        var hits = StateDb.SearchSessions("Write", _workspace);
        Assert.Contains(hits, hit => hit["sessionId"] == session.SessionId);
        session.Close();
    }

    [Fact]
    public void EveryCatalogToolHasAHandler()
    {
        var catalog = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "..", "..", "contract", "agent-tools.json"));
        if (!File.Exists(catalog))
        {
            catalog = Path.GetFullPath(Path.Combine(Directory.GetCurrentDirectory(), "contract", "agent-tools.json"));
        }
        var names = JsonNode.Parse(File.ReadAllText(catalog)) as JsonArray ?? [];
        Process.Start(new ProcessStartInfo { FileName = "git", Arguments = "init", WorkingDirectory = _workspace, RedirectStandardOutput = true, RedirectStandardError = true })!.WaitForExit();
        var host = new ToolHost(_workspace, "s1", "agent", null, null, true);
        var missing = new List<string>();
        foreach (var row in names)
        {
            var name = row?["function"]?["name"]?.GetValue<string>() ?? "";
            var output = host.Execute(name, new JsonObject());
            if (output.Contains("no tool named")) missing.Add(name);
        }
        Assert.Empty(missing);
    }

    [Fact]
    public void ReadMatchesNodeNumberedFileHeader()
    {
        var host = new ToolHost(_workspace, "s1", "agent", null, null, true);
        var output = host.Execute("read", new JsonObject { ["path"] = "hello.txt" });
        Assert.StartsWith("FILE hello.txt lines 1-2/2", output);
        Assert.Contains("   1|Hello, World!", output);
        Assert.Contains("(end of file", output);
    }

    [Fact]
    public void ExistingTestAssertionChangeIsRefused()
    {
        var tests = Path.Combine(_workspace, "tests");
        Directory.CreateDirectory(tests);
        var target = Path.Combine(tests, "CartTests.cs");
        File.WriteAllText(target, "Assert.Equal(1, n);\n");
        var host = new ToolHost(_workspace, "s1", "agent", null, null, true);
        host.Execute("read", new JsonObject { ["path"] = "tests/CartTests.cs" });
        var output = host.Execute("edit", new JsonObject
        {
            ["path"] = "tests/CartTests.cs",
            ["old_string"] = "Assert.Equal(1, n);",
            ["new_string"] = "Assert.Equal(2, n);",
        });
        Assert.Contains("assertion changed or disappeared", output);
        Assert.Equal("Assert.Equal(1, n);\n", File.ReadAllText(target));
    }

    [Fact]
    public void GitStatusReadsWorkingTree()
    {
        File.WriteAllText(Path.Combine(_workspace, "a.txt"), "a\n");
        Process.Start(new ProcessStartInfo { FileName = "git", Arguments = "init", WorkingDirectory = _workspace, RedirectStandardOutput = true, RedirectStandardError = true })!.WaitForExit();
        var host = new ToolHost(_workspace, null, "agent", null, null, true);
        var output = host.Execute("git_status", new JsonObject());
        Assert.DoesNotContain("no tool named", output);
        Assert.True(output.Contains("a.txt") || output.Contains("##"));
    }

    [Fact]
    public async Task RunAgentRefusesSubmitWithoutWrites()
    {
        var rounds = 0;
        using var model = ScriptedModel.Start(body =>
        {
            rounds++;
            if (rounds == 1) return Tool("submit_and_exit", new JsonObject { ["summary"] = "nothing written", ["verified"] = true });
            Assert.Contains("no files were written", body.ToJsonString());
            return Reply("still working");
        });
        var result = await Loop.RunAgent(
            _workspace,
            "do the feature",
            Llm(model.BaseUrl),
            maxSteps: 4,
            hardCap: 4,
            home: _home);
        Assert.NotEqual("nothing written", result["reply"]?.GetValue<string>());
    }

    [Fact]
    public async Task SlashGoal()
    {
        var session = new ChatSession(_workspace, Llm("http://127.0.0.1:9/v1"), _home, connectMcp: false);
        session.Open();
        var result = await session.Send("/goal ship dotnet");
        Assert.Contains("ship dotnet", result["reply"]!.GetValue<string>());
        session.Close();
    }

    [Fact]
    public async Task AskUserWithoutCallback()
    {
        var rounds = 0;
        using var model = ScriptedModel.Start(body =>
        {
            rounds++;
            if (rounds == 1) return Tool("ask_user", new JsonObject { ["question"] = "Ship it?" });
            Assert.Contains("NotRun: ask_user needs an onAskUser host callback", body.ToJsonString());
            return Reply("asked");
        });
        var session = new ChatSession(_workspace, Llm(model.BaseUrl), _home, connectMcp: false);
        session.Open();
        await session.Send("Ask the user");
        session.Close();
    }

    [Fact]
    public async Task EditMissingOldString()
    {
        var rounds = 0;
        using var model = ScriptedModel.Start(body =>
        {
            rounds++;
            if (rounds == 1) return Tool("read", new JsonObject { ["path"] = "hello.txt" });
            if (rounds == 2) return Tool("edit", new JsonObject { ["path"] = "hello.txt", ["old_string"] = "missing", ["new_string"] = "x" });
            Assert.Contains("old_string was not found", body.ToJsonString());
            return Reply("refused");
        });
        var session = new ChatSession(_workspace, Llm(model.BaseUrl), _home, connectMcp: false);
        session.Open();
        await session.Send("Edit hello.txt");
        Assert.Equal("Hello, World!\n", File.ReadAllText(Path.Combine(_workspace, "hello.txt")));
        session.Close();
    }

    [Fact]
    public async Task OracleRedIsNotDone()
    {
        Oracle.Write(_workspace, ["exit 1"]);
        var rounds = 0;
        using var model = ScriptedModel.Start(_ =>
        {
            rounds++;
            if (rounds == 1) return Tool("write", new JsonObject { ["path"] = "a.txt", ["content"] = "x\n" });
            return Reply("done");
        });
        var result = await Loop.RunAgent(_workspace, "write a.txt", Llm(model.BaseUrl), maxSteps: 4, hardCap: 4);
        Assert.NotEqual("done", result["loopExit"]!.GetValue<string>());
    }

    [Fact]
    public async Task InvalidShellWritesLesson()
    {
        var rounds = 0;
        using var model = ScriptedModel.Start(_ =>
        {
            rounds++;
            if (rounds == 1) return Tool("shell", new JsonObject { ["command"] = "cf_missing_command_xyz" });
            return Reply("shell failed");
        });
        await Loop.RunAgent(_workspace, "run a bad command", Llm(model.BaseUrl), sessionId: "lesson-session");
        Assert.True(File.Exists(Path.Combine(_workspace, ".CodeForge", "memory", "lessons.json")));
        var lessons = Memory.LoadLessons(_workspace)["lessons"] as JsonArray;
        Assert.True(lessons is { Count: > 0 });
    }

    [Fact]
    public void McpIgnoresLooseFile()
    {
        File.WriteAllText(Path.Combine(_home, "mcp.json"), """{"mcpServers":{"loose":{"command":"node"}}}""");
        var session = new ChatSession(_workspace, Llm("http://127.0.0.1:9/v1"), _home, connectMcp: true);
        session.Open();
        Assert.Empty(session.McpTools);
        session.Close();
    }

    [Fact]
    public async Task BudgetContinue()
    {
        using var model = ScriptedModel.Start(_ => Tool("list", new JsonObject { ["path"] = "." }));
        var session = new ChatSession(_workspace, Llm(model.BaseUrl), _home, connectMcp: false, maxSteps: 1, hardCap: 1);
        session.Open();
        var first = await session.Send("keep listing");
        Assert.Equal("budget", first["loopExit"]!.GetValue<string>());
        Assert.True(session.ContinueAvailable);
        session.Close();
    }

    [Fact]
    public async Task SkillCatalogOnToolAndBodyOnCall()
    {
        var skillDir = Path.Combine(_workspace, ".CodeForge", "skills");
        Directory.CreateDirectory(skillDir);
        File.WriteAllText(
            Path.Combine(skillDir, "workspace-marker.md"),
            "---\nname: workspace-marker\ndescription: Workspace skill used by the SDK test.\n---\n\nWORKSPACE_SKILL_BODY_MARKER\n");
        var rounds = new List<JsonObject>();
        using var model = ScriptedModel.Start(body =>
        {
            rounds.Add(body);
            if (rounds.Count == 1) return Tool("skill", new JsonObject { ["name"] = "workspace-marker" });
            return Reply("loaded skill");
        });
        var session = new ChatSession(_workspace, Llm(model.BaseUrl), _home, connectMcp: false);
        session.Open();
        await session.Send("Load the workspace skill");
        var firstTools = rounds[0]["tools"]?.ToJsonString() ?? "";
        Assert.Contains("workspace-marker", firstTools);
        Assert.Contains("review", firstTools);
        Assert.Contains("Available skills:", firstTools);
        Assert.DoesNotContain("WORKSPACE_SKILL_BODY_MARKER", rounds[0]["messages"]?.ToJsonString() ?? "");
        Assert.Contains("WORKSPACE_SKILL_BODY_MARKER", rounds[1]["messages"]?.ToJsonString() ?? "");
        session.Close();
    }

    [Fact]
    public async Task SkillReviewDoesNotResolveToReviewBugbot()
    {
        var rounds = new List<JsonObject>();
        using var model = ScriptedModel.Start(body =>
        {
            rounds.Add(body);
            if (rounds.Count == 1) return Tool("skill", new JsonObject { ["name"] = "review" });
            return Reply("loaded review");
        });
        var session = new ChatSession(_workspace, Llm(model.BaseUrl), _home, connectMcp: false);
        session.Open();
        await session.Send("Load the review skill");
        var second = rounds[1]["messages"]?.ToJsonString() ?? "";
        Assert.Contains("# Skill: review", second);
        Assert.Contains("# Review", second);
        Assert.DoesNotContain("# Skill: review-bugbot", second);
        session.Close();
    }

    [Fact]
    public async Task SubmitAndExitClosesAfterWrite()
    {
        var rounds = 0;
        using var model = ScriptedModel.Start(_ =>
        {
            rounds++;
            if (rounds == 1) return Tool("write", new JsonObject { ["path"] = "done.txt", ["content"] = "ok\n" });
            if (rounds == 2) return Reply("finished in prose");
            if (rounds == 3)
            {
                return new JsonObject
                {
                    ["tool_calls"] = new JsonArray
                    {
                        new JsonObject { ["name"] = "set_verify_command", ["arguments"] = new JsonObject { ["none"] = "plain directory" } },
                        new JsonObject { ["name"] = "submit_and_exit", ["arguments"] = new JsonObject { ["summary"] = "wrote done.txt", ["verified"] = true } },
                    },
                };
            }
            throw new InvalidOperationException("submit_and_exit should have closed the turn");
        });
        var result = await Loop.RunAgent(_workspace, "write done.txt", Llm(model.BaseUrl), maxSteps: 6, hardCap: 6);
        Assert.Equal("done", result["loopExit"]!.GetValue<string>());
        Assert.Equal("wrote done.txt", result["reply"]!.GetValue<string>());
        Assert.Equal("ok\n", File.ReadAllText(Path.Combine(_workspace, "done.txt")));
    }

    [Fact]
    public async Task TwoSessionsKeepSeparateHomes()
    {
        var homeA = Path.Combine(_root, "home-a");
        var homeB = Path.Combine(_root, "home-b");
        var decoy = Path.Combine(_root, "decoy");
        var wsA = Path.Combine(_root, "ws-a");
        var wsB = Path.Combine(_root, "ws-b");
        foreach (var home in new[] { homeA, homeB, decoy })
        {
            Directory.CreateDirectory(Path.Combine(home, "ai"));
            File.WriteAllText(Path.Combine(home, "ai", "settings.json"), File.ReadAllText(Path.Combine(_home, "ai", "settings.json")));
        }
        Directory.CreateDirectory(wsA);
        Directory.CreateDirectory(wsB);
        File.WriteAllText(Path.Combine(wsA, "hello.txt"), "Hello, World!\n");
        File.WriteAllText(Path.Combine(wsB, "hello.txt"), "Hello, World!\n");
        Environment.SetEnvironmentVariable("CODEFORGE_HOME", decoy);
        StateDb.Close();

        using var model = ScriptedModel.Start(body =>
        {
            var messages = body["messages"] as JsonArray ?? [];
            var user = "";
            for (var i = messages.Count - 1; i >= 0; i--)
            {
                if (messages[i]?["role"]?.GetValue<string>() == "user")
                {
                    user = messages[i]?["content"]?.GetValue<string>() ?? "";
                    break;
                }
            }
            var tools = messages.Count(m => m?["role"]?.GetValue<string>() == "tool");
            if (user.Contains("alpha.txt") && tools == 0) return Tool("write", new JsonObject { ["path"] = "alpha.txt", ["content"] = "A\n" });
            if (user.Contains("beta.txt") && tools == 0) return Tool("write", new JsonObject { ["path"] = "beta.txt", ["content"] = "B\n" });
            if (tools > 0 && !body.ToJsonString().Contains("submit_and_exit"))
            {
                return new JsonObject
                {
                    ["tool_calls"] = new JsonArray
                    {
                        new JsonObject { ["name"] = "set_verify_command", ["arguments"] = new JsonObject { ["none"] = "plain directory" } },
                        new JsonObject { ["name"] = "submit_and_exit", ["arguments"] = new JsonObject { ["summary"] = "wrote file", ["verified"] = true } },
                    },
                };
            }
            return Reply("wrote file");
        });

        var sessionA = new ChatSession(wsA, Llm(model.BaseUrl), homeA, connectMcp: false);
        var sessionB = new ChatSession(wsB, Llm(model.BaseUrl), homeB, connectMcp: false);
        sessionA.Open();
        sessionB.Open();
        Assert.False(string.IsNullOrWhiteSpace(sessionA.SessionId));
        Assert.False(string.IsNullOrWhiteSpace(sessionB.SessionId));
        Assert.NotEqual(sessionA.SessionId, sessionB.SessionId);
        var turnA = await sessionA.Send("Write alpha.txt with A");
        var turnB = await sessionB.Send("Write beta.txt with B");
        Assert.NotEqual("error", turnA["loopExit"]!.GetValue<string>());
        Assert.NotEqual("error", turnB["loopExit"]!.GetValue<string>());
        Assert.Equal("A\n", File.ReadAllText(Path.Combine(wsA, "alpha.txt")));
        Assert.Equal("B\n", File.ReadAllText(Path.Combine(wsB, "beta.txt")));
        Assert.False(File.Exists(Path.Combine(wsA, "beta.txt")));
        Assert.False(File.Exists(Path.Combine(wsB, "alpha.txt")));
        Assert.True(File.Exists(Path.Combine(homeA, "ai", "state.db")));
        Assert.True(File.Exists(Path.Combine(homeB, "ai", "state.db")));
        Assert.False(File.Exists(Path.Combine(decoy, "ai", "state.db")));
        sessionA.Close();
        sessionB.Close();
    }

    [Fact]
    public void BuildOutputShipsBuiltinSkills()
    {
        var root = Paths.PackageRoot();
        Assert.True(File.Exists(Path.Combine(root, "resources", "skills", "review.md")));
        Assert.True(File.Exists(Path.Combine(AppContext.BaseDirectory, "resources", "skills", "review.md")));
        Assert.True(File.Exists(Path.Combine(AppContext.BaseDirectory, "contract", "agent-tools.json")));
    }

    private static JsonObject Llm(string baseUrl) => new()
    {
        ["baseUrl"] = baseUrl,
        ["model"] = "scripted-model",
        ["apiKey"] = "test",
        ["provider"] = "openai",
    };

    private static JsonObject Tool(string name, JsonObject args) => new()
    {
        ["tool_calls"] = new JsonArray { new JsonObject { ["name"] = name, ["arguments"] = args } },
    };

    private static JsonObject Reply(string content) => new() { ["content"] = content };
}

internal sealed class ScriptedModel : IDisposable
{
    private readonly HttpListener _listener;
    public string BaseUrl { get; }

    private ScriptedModel(HttpListener listener, string baseUrl)
    {
        _listener = listener;
        BaseUrl = baseUrl;
    }

    public static ScriptedModel Start(Func<JsonObject, JsonObject> handler)
    {
        var listener = new HttpListener();
        var port = FreePort();
        listener.Prefixes.Add($"http://127.0.0.1:{port}/");
        listener.Start();
        var model = new ScriptedModel(listener, $"http://127.0.0.1:{port}/v1");
        _ = Task.Run(async () =>
        {
            while (listener.IsListening)
            {
                HttpListenerContext ctx;
                try { ctx = await listener.GetContextAsync(); }
                catch { break; }
                using var reader = new StreamReader(ctx.Request.InputStream, ctx.Request.ContentEncoding);
                var body = JsonNode.Parse(await reader.ReadToEndAsync()) as JsonObject ?? new JsonObject();
                var step = handler(body);
                var toolCalls = new JsonArray();
                var i = 0;
                foreach (var node in step["tool_calls"] as JsonArray ?? [])
                {
                    if (node is not JsonObject call) continue;
                    var args = call["arguments"];
                    toolCalls.Add(new JsonObject
                    {
                        ["id"] = $"call_{i++}",
                        ["type"] = "function",
                        ["function"] = new JsonObject
                        {
                            ["name"] = call["name"]?.DeepClone(),
                            ["arguments"] = args is JsonObject obj ? obj.ToJsonString() : args?.GetValue<string>() ?? "{}",
                        },
                    });
                }
                var message = new JsonObject { ["role"] = "assistant", ["content"] = step["content"]?.GetValue<string>() ?? "" };
                if (toolCalls.Count > 0) message["tool_calls"] = toolCalls;
                var payload = new JsonObject
                {
                    ["id"] = "scripted",
                    ["choices"] = new JsonArray
                    {
                        new JsonObject
                        {
                            ["index"] = 0,
                            ["message"] = message,
                            ["finish_reason"] = toolCalls.Count > 0 ? "tool_calls" : "stop",
                        },
                    },
                };
                var data = Encoding.UTF8.GetBytes(payload.ToJsonString());
                ctx.Response.StatusCode = 200;
                ctx.Response.ContentType = "application/json";
                ctx.Response.OutputStream.Write(data);
                ctx.Response.Close();
            }
        });
        return model;
    }

    public void Dispose()
    {
        try { _listener.Stop(); } catch { /* closed */ }
        _listener.Close();
    }

    private static int FreePort()
    {
        var listener = new System.Net.Sockets.TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();
        return port;
    }
}
