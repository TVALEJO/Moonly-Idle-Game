using SteamKit2.Authentication;

namespace Moonly.Agent;

/// <summary>Asks the UI for Steam Guard codes and waits for the answer.</summary>
sealed class UiAuthenticator : IAuthenticator
{
    TaskCompletionSource<string>? pending;

    public void Submit(string code) => pending?.TrySetResult(code.Trim().ToUpperInvariant());

    public void Cancel() => pending?.TrySetCanceled();

    Task<string> Ask(string kind, string? email, bool retry)
    {
        pending = new TaskCompletionSource<string>(TaskCreationOptions.RunContinuationsAsynchronously);
        Out.Emit("needCode", new { kind, email, retry });
        return pending.Task;
    }

    public Task<string> GetDeviceCodeAsync(bool previousCodeWasIncorrect) => Ask("device", null, previousCodeWasIncorrect);

    public Task<string> GetEmailCodeAsync(string email, bool previousCodeWasIncorrect) => Ask("email", email, previousCodeWasIncorrect);

    // Returning false makes Steam fall back to a typed code, which works for everyone.
    // Users who prefer the mobile app can sign in with the QR code instead.
    public Task<bool> AcceptDeviceConfirmationAsync() => Task.FromResult(false);
}
