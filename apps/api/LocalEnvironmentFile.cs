namespace AIOrganiser.Api;

public static class LocalEnvironmentFile
{
    private static readonly IReadOnlyDictionary<string, string> EnvironmentAliases =
        new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["NEXT_PUBLIC_SUPABASE_URL"] = "Supabase__Url",
            ["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"] = "Supabase__PublishableKey",
            ["SUPABASE_SERVICE_ROLE_KEY"] = "Supabase__ServiceRoleKey",
            ["EMAIL_SMTP_HOST"] = "Email__SmtpHost",
            ["EMAIL_SMTP_PORT"] = "Email__SmtpPort",
            ["EMAIL_SMTP_USERNAME"] = "Email__SmtpUsername",
            ["EMAIL_SMTP_PASSWORD"] = "Email__SmtpPassword",
            ["EMAIL_FROM"] = "Email__From",
            ["EMAIL_ENABLE_SSL"] = "Email__EnableSsl",
            ["EMAIL_TIME_ZONE_ID"] = "Email__TimeZoneId",
            ["GEMINI_API_KEY"] = "Gemini__ApiKey",
            ["GEMINI_MODELS"] = "Gemini__Models"
        };

    public static void LoadRepositoryEnvironmentFile()
    {
        var environmentFile = FindEnvironmentFile();
        if (environmentFile is null) return;

        foreach (var line in File.ReadLines(environmentFile))
        {
            var trimmed = line.Trim();
            if (trimmed.Length == 0 || trimmed.StartsWith('#')) continue;
            if (trimmed.StartsWith("export ", StringComparison.Ordinal))
                trimmed = trimmed[7..].TrimStart();

            var separator = trimmed.IndexOf('=');
            if (separator < 1) continue;

            var name = trimmed[..separator].Trim();
            if (!EnvironmentAliases.TryGetValue(name, out var environmentName)) continue;
            if (!string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable(environmentName))) continue;

            var value = Unquote(trimmed[(separator + 1)..].Trim());
            if (value.Length > 0) Environment.SetEnvironmentVariable(environmentName, value);
        }
    }

    private static string? FindEnvironmentFile()
    {
        foreach (var start in new[] { Directory.GetCurrentDirectory(), AppContext.BaseDirectory }.Distinct())
        {
            var directory = new DirectoryInfo(start);
            while (directory is not null)
            {
                var candidate = Path.Combine(directory.FullName, ".env");
                if (File.Exists(candidate)) return candidate;
                directory = directory.Parent;
            }
        }

        return null;
    }

    private static string Unquote(string value)
    {
        if (value.Length >= 2 && value[0] == value[^1] && value[0] is '\'' or '"')
            return value[1..^1];

        var commentIndex = value.IndexOf(" #", StringComparison.Ordinal);
        return commentIndex >= 0 ? value[..commentIndex].TrimEnd() : value;
    }
}
