using System.Text.Json.Nodes;
using Kortexio.CodeForge.Harness;

if (args.Length < 1)
{
    Console.Error.WriteLine("usage: dotnet run --project examples/dotnet -- <workspace> [task]");
    return 2;
}

var workspace = args[0];
var task = args.Length > 1 ? args[1] : "Fix the failing test described in the issue.";
var result = await Loop.RunAgent(
    workspace,
    task,
    new JsonObject
    {
        ["baseUrl"] = Environment.GetEnvironmentVariable("CODEFORGE_BASE_URL") ?? "http://127.0.0.1:11434/v1",
        ["apiKey"] = Environment.GetEnvironmentVariable("CODEFORGE_API_KEY") ?? "",
        ["model"] = Environment.GetEnvironmentVariable("CODEFORGE_MODEL") ?? "qwen4-35b-a3b",
    });

Console.WriteLine(result.ToJsonString());
return result["loopExit"]?.GetValue<string>() == "done" ? 0 : 1;
