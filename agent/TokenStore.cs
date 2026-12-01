using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Moonly.Agent;

/// <summary>
/// Stores Steam refresh tokens encrypted with Windows DPAPI (current user only).
/// Passwords are never stored.
/// </summary>
static class TokenStore
{
    static readonly byte[] Entropy = Encoding.UTF8.GetBytes("MoonlyIdle.v1.tokens");

    static string Dir
    {
        get
        {
            var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "MoonlyIdle", "accounts");
            Directory.CreateDirectory(dir);
            return dir;
        }
    }

    static string FileFor(string accountName)
    {
        var safe = new string(accountName.ToLowerInvariant().Where(c => char.IsLetterOrDigit(c) || c is '_' or '-' or '.').ToArray());
        return Path.Combine(Dir, $"{safe}.tok");
    }

    record Entry(string AccountName, string RefreshToken);

    public static void Save(string accountName, string refreshToken)
    {
        var json = JsonSerializer.SerializeToUtf8Bytes(new Entry(accountName, refreshToken));
        File.WriteAllBytes(FileFor(accountName), ProtectedData.Protect(json, Entropy, DataProtectionScope.CurrentUser));
    }

    static Entry? Read(string path)
    {
        try
        {
            var json = ProtectedData.Unprotect(File.ReadAllBytes(path), Entropy, DataProtectionScope.CurrentUser);
            return JsonSerializer.Deserialize<Entry>(json);
        }
        catch
        {
            return null;
        }
    }

    public static string? Load(string accountName)
    {
        var path = FileFor(accountName);
        return File.Exists(path) ? Read(path)?.RefreshToken : null;
    }

    public static void Delete(string? accountName)
    {
        if (string.IsNullOrEmpty(accountName)) return;
        var path = FileFor(accountName);
        if (File.Exists(path)) File.Delete(path);
    }

    public static IEnumerable<string> List() =>
        Directory.EnumerateFiles(Dir, "*.tok").Select(Read).Where(e => e is not null).Select(e => e!.AccountName);
}
