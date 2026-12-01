using System.Text.Json.Nodes;
using SteamKit2;
using SteamKit2.Authentication;
using SteamKit2.Internal;

namespace Moonly.Agent;

/// <summary>A single Steam account connection: sign-in, auto-reconnect, owned games and idling.</summary>
sealed class SteamSession
{
    const int MaxIdleGames = 32;
    const string DeviceName = "Moonly Idle";

    readonly SteamClient client;
    readonly CallbackManager manager;
    readonly SteamUser user;
    readonly SteamFriends friends;
    readonly SteamUnifiedMessages unified;
    readonly UiAuthenticator authenticator = new();

    volatile bool running = true;
    volatile bool wantOnline;
    volatile bool userDisconnect;
    volatile bool loggedOn;
    int reconnectAttempt;

    Func<Task>? onConnected;
    CancellationTokenSource? authCts;
    string? accountName;
    string? refreshToken;
    SteamID? steamId;
    List<uint> idling = new();
    DateTimeOffset? idleStartedAt;

    public SteamSession()
    {
        var config = SteamConfiguration.Create(b => b.WithConnectionTimeout(TimeSpan.FromSeconds(30)));
        client = new SteamClient(config);
        manager = new CallbackManager(client);
        user = client.GetHandler<SteamUser>()!;
        friends = client.GetHandler<SteamFriends>()!;
        unified = client.GetHandler<SteamUnifiedMessages>()!;

        manager.Subscribe<SteamClient.ConnectedCallback>(OnConnected);
        manager.Subscribe<SteamClient.DisconnectedCallback>(OnDisconnected);
        manager.Subscribe<SteamUser.LoggedOnCallback>(OnLoggedOn);
        manager.Subscribe<SteamUser.LoggedOffCallback>(OnLoggedOff);
        manager.Subscribe<SteamUser.AccountInfoCallback>(OnAccountInfo);
    }

    public void Start()
    {
        new Thread(() =>
        {
            while (running) manager.RunWaitCallbacks(TimeSpan.FromMilliseconds(500));
        })
        { IsBackground = true, Name = "steam-callbacks" }.Start();
    }

    public void Shutdown()
    {
        wantOnline = false;
        userDisconnect = true;
        if (client.IsConnected)
        {
            if (loggedOn)
            {
                SendGamesPlayed(Array.Empty<uint>());
                user.LogOff();
            }
            client.Disconnect();
        }
        running = false;
    }

    public void Handle(JsonObject cmd)
    {
        switch ((string?)cmd["cmd"])
        {
            case "loginCredentials":
                LoginWithCredentials((string)cmd["username"]!, (string)cmd["password"]!);
                break;
            case "loginQr":
                LoginWithQr();
                break;
            case "loginSaved":
                LoginWithSavedToken((string)cmd["accountName"]!);
                break;
            case "submitCode":
                authenticator.Submit((string?)cmd["code"] ?? "");
                break;
            case "cancelLogin":
                authCts?.Cancel();
                authenticator.Cancel();
                GoOffline();
                break;
            case "getGames":
                _ = FetchGames();
                break;
            case "idle":
                SetIdle(cmd["appIds"]!.AsArray().Select(n => (uint)n!).ToList());
                break;
            case "stopIdle":
                SetIdle(new List<uint>());
                break;
            case "logout":
                Logout(forget: (bool?)cmd["forget"] == true);
                break;
            case "listSaved":
                Out.Emit("savedAccounts", new { accounts = TokenStore.List().ToList() });
                break;
            default:
                Out.Emit("error", new { message = $"Comando desconocido: {(string?)cmd["cmd"]}" });
                break;
        }
    }

    // ---------- Sign-in ----------

    /// <summary>Only one sign-in attempt at a time: a new one cancels a pending QR or credentials session.</summary>
    CancellationToken NewAuthAttempt()
    {
        authCts?.Cancel();
        authCts = new CancellationTokenSource();
        return authCts.Token;
    }

    void LoginWithCredentials(string username, string password) => ConnectThen(async () =>
    {
        var token = NewAuthAttempt();
        var session = await client.Authentication.BeginAuthSessionViaCredentialsAsync(new AuthSessionDetails
        {
            Username = username,
            Password = password,
            IsPersistentSession = true,
            Authenticator = authenticator,
            DeviceFriendlyName = DeviceName,
        });
        var result = await session.PollingWaitForResultAsync(token);
        CompleteAuth(result.AccountName, result.RefreshToken);
    });

    void LoginWithQr() => ConnectThen(async () =>
    {
        var token = NewAuthAttempt();
        var session = await client.Authentication.BeginAuthSessionViaQRAsync(new AuthSessionDetails
        {
            IsPersistentSession = true,
            DeviceFriendlyName = DeviceName,
        });
        Out.Emit("qr", new { url = session.ChallengeURL });
        session.ChallengeURLChanged = () => Out.Emit("qr", new { url = session.ChallengeURL });
        var result = await session.PollingWaitForResultAsync(token);
        CompleteAuth(result.AccountName, result.RefreshToken);
    });

    void LoginWithSavedToken(string name)
    {
        var token = TokenStore.Load(name);
        if (token is null)
        {
            Out.Emit("loginFailed", new { message = "No hay sesión guardada para esta cuenta", needsLogin = true });
            return;
        }
        ConnectThen(() =>
        {
            CompleteAuth(name, token);
            return Task.CompletedTask;
        });
    }

    void CompleteAuth(string name, string token)
    {
        accountName = name;
        refreshToken = token;
        TokenStore.Save(name, token);
        Out.Emit("status", new { state = "loggingIn", accountName = name });
        user.LogOn(new SteamUser.LogOnDetails
        {
            Username = name,
            AccessToken = token,
            ShouldRememberPassword = true,
        });
    }

    void ConnectThen(Func<Task> action)
    {
        onConnected = action;
        wantOnline = true;
        userDisconnect = false;
        if (client.IsConnected)
        {
            RunPending();
        }
        else
        {
            Out.Emit("status", new { state = "connecting" });
            client.Connect();
        }
    }

    void RunPending()
    {
        var action = Interlocked.Exchange(ref onConnected, null);
        if (action is null) return;
        _ = Task.Run(async () =>
        {
            try
            {
                await action();
            }
            catch (OperationCanceledException)
            {
                // Replaced by a newer sign-in attempt, or cancelled by the user (GoOffline already reported it).
            }
            catch (AuthenticationException e)
            {
                Out.Emit("loginFailed", new { message = DescribeResult(e.Result) });
                GoOffline();
            }
            catch (Exception e)
            {
                Out.Emit("loginFailed", new { message = e.Message });
                GoOffline();
            }
        });
    }

    void Logout(bool forget)
    {
        if (loggedOn)
        {
            SendGamesPlayed(Array.Empty<uint>());
            user.LogOff();
        }
        idling = new List<uint>();
        if (forget) TokenStore.Delete(accountName);
        refreshToken = null;
        GoOffline();
    }

    void GoOffline()
    {
        wantOnline = false;
        userDisconnect = true;
        if (client.IsConnected) client.Disconnect();
        Out.Emit("status", new { state = "offline" });
    }

    // ---------- Callbacks ----------

    void OnConnected(SteamClient.ConnectedCallback cb)
    {
        reconnectAttempt = 0;
        Out.Emit("status", new { state = "connected" });
        if (onConnected is not null)
        {
            RunPending();
        }
        else if (wantOnline && accountName is not null && refreshToken is not null)
        {
            Out.Log("info", "Reconectado. Volviendo a iniciar sesión…");
            CompleteAuth(accountName, refreshToken);
        }
    }

    void OnDisconnected(SteamClient.DisconnectedCallback cb)
    {
        loggedOn = false;
        if (userDisconnect || !wantOnline || refreshToken is null)
        {
            Out.Emit("status", new { state = "offline" });
            return;
        }

        reconnectAttempt++;
        var delay = Math.Min(60, 5 * reconnectAttempt);
        Out.Emit("status", new { state = "reconnecting", inSeconds = delay });
        Out.Log("warn", $"Conexión con Steam perdida. Reintentando en {delay}s (intento {reconnectAttempt}).");
        _ = Task.Delay(TimeSpan.FromSeconds(delay)).ContinueWith(_ =>
        {
            if (wantOnline && !client.IsConnected) client.Connect();
        });
    }

    void OnLoggedOn(SteamUser.LoggedOnCallback cb)
    {
        if (cb.Result != EResult.OK)
        {
            if (cb.Result is EResult.TryAnotherCM or EResult.ServiceUnavailable or EResult.Timeout)
            {
                Out.Log("warn", $"Steam respondió {cb.Result}; se reintentará.");
                return; // Steam drops the connection and OnDisconnected retries.
            }

            if (cb.Result is EResult.AccessDenied or EResult.InvalidPassword or EResult.Expired or EResult.Revoked)
            {
                TokenStore.Delete(accountName);
                refreshToken = null;
            }
            Out.Emit("loginFailed", new { message = DescribeResult(cb.Result), needsLogin = refreshToken is null });
            GoOffline();
            return;
        }

        loggedOn = true;
        steamId = cb.ClientSteamID;
        Out.Emit("loggedIn", new { accountName, steamId = steamId?.ConvertToUInt64().ToString() });
        friends.SetPersonaState(EPersonaState.Online);

        if (idling.Count > 0)
        {
            SendGamesPlayed(idling);
            Out.Log("info", $"Idle reanudado en {idling.Count} juego(s).");
        }
    }

    void OnLoggedOff(SteamUser.LoggedOffCallback cb)
    {
        loggedOn = false;
        if (cb.Result == EResult.LoggedInElsewhere)
        {
            // The account was opened in a real game: step aside instead of fighting for the session.
            wantOnline = false;
            Out.Log("warn", "La cuenta se abrió en otro lugar. Moonly Idle se ha desconectado.");
        }
        Out.Emit("loggedOff", new { reason = DescribeResult(cb.Result) });
    }

    void OnAccountInfo(SteamUser.AccountInfoCallback cb) =>
        Out.Emit("profile", new { personaName = cb.PersonaName, country = cb.Country });

    // ---------- Games ----------

    async Task FetchGames()
    {
        if (!loggedOn || steamId is null)
        {
            Out.Emit("error", new { message = "Inicia sesión antes de cargar los juegos" });
            return;
        }

        try
        {
            var player = unified.CreateService<Player>();
            var response = await player.GetOwnedGames(new CPlayer_GetOwnedGames_Request
            {
                steamid = steamId.ConvertToUInt64(),
                include_appinfo = true,
                include_played_free_games = true,
            });

            if (response.Result != EResult.OK)
            {
                Out.Emit("error", new { message = $"No se pudo cargar la biblioteca: {response.Result}" });
                return;
            }

            var games = response.Body.games
                .Select(g => new
                {
                    appId = (uint)g.appid,
                    name = g.name,
                    playtimeMinutes = g.playtime_forever,
                    iconHash = g.img_icon_url,
                    lastPlayed = g.rtime_last_played,
                })
                .OrderBy(g => g.name, StringComparer.OrdinalIgnoreCase)
                .ToList();

            Out.Emit("games", new { games });
        }
        catch (Exception e)
        {
            Out.Emit("error", new { message = $"No se pudo cargar la biblioteca: {e.Message}" });
        }
    }

    void SetIdle(List<uint> appIds)
    {
        idling = appIds.Distinct().Take(MaxIdleGames).ToList();
        idleStartedAt = idling.Count > 0 ? DateTimeOffset.UtcNow : null;
        if (loggedOn) SendGamesPlayed(idling);
        Out.Emit("idling", new { appIds = idling, startedAt = idleStartedAt?.ToUnixTimeMilliseconds() });
    }

    void SendGamesPlayed(IEnumerable<uint> appIds)
    {
        var msg = new ClientMsgProtobuf<CMsgClientGamesPlayed>(EMsg.ClientGamesPlayedWithDataBlob);
        msg.Body.client_os_type = (uint)EOSType.Windows10;
        foreach (var id in appIds)
        {
            msg.Body.games_played.Add(new CMsgClientGamesPlayed.GamePlayed { game_id = id });
        }
        client.Send(msg);
    }

    static string DescribeResult(EResult r) => r switch
    {
        EResult.InvalidPassword => "Usuario o contraseña incorrectos",
        EResult.AccessDenied => "Acceso denegado. Vuelve a iniciar sesión",
        EResult.Expired => "La sesión guardada caducó. Vuelve a iniciar sesión",
        EResult.Revoked => "La sesión fue revocada. Vuelve a iniciar sesión",
        EResult.RateLimitExceeded => "Demasiados intentos. Espera unos minutos",
        EResult.TwoFactorCodeMismatch => "Código de Steam Guard incorrecto",
        EResult.LoggedInElsewhere => "La cuenta se abrió en otro lugar",
        EResult.LogonSessionReplaced => "La sesión fue reemplazada por otra",
        _ => r.ToString(),
    };
}
