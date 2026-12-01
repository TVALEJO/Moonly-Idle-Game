// Moonly Idle agent: one process per Steam account.
// Protocol: one JSON object per line. Commands arrive on stdin, events leave on stdout.
using System.Text;
using System.Text.Json.Nodes;
using Moonly.Agent;

Console.InputEncoding = new UTF8Encoding(false);
Console.OutputEncoding = new UTF8Encoding(false);

var session = new SteamSession();
session.Start();
Out.Emit("ready", new { version = typeof(SteamSession).Assembly.GetName().Version?.ToString(3) });

string? line;
while ((line = Console.In.ReadLine()) != null)
{
    line = line.TrimStart('﻿');
    if (string.IsNullOrWhiteSpace(line)) continue;
    try
    {
        var cmd = JsonNode.Parse(line)?.AsObject();
        if (cmd is null) continue;
        if ((string?)cmd["cmd"] == "shutdown") break;
        session.Handle(cmd);
    }
    catch (Exception e)
    {
        Out.Emit("error", new { message = e.Message });
    }
}

// stdin closed (the app exited) or shutdown requested: sign off cleanly.
session.Shutdown();
