using System.Text.Json;
using System.Text.Json.Nodes;

namespace Moonly.Agent;

/// <summary>Writes protocol events to stdout, one JSON object per line.</summary>
static class Out
{
    static readonly object Gate = new();
    static readonly JsonSerializerOptions Options = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };

    public static void Emit(string type, object? data = null)
    {
        var node = data is null ? new JsonObject() : JsonSerializer.SerializeToNode(data, Options)!.AsObject();
        node["type"] = type;
        var json = node.ToJsonString(Options);
        lock (Gate)
        {
            Console.Out.WriteLine(json);
            Console.Out.Flush();
        }
    }

    public static void Log(string level, string message) => Emit("log", new { level, message });
}
