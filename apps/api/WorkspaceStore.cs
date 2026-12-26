using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace AIOrganiser.Api;

public sealed class WorkspaceStore(HttpClient httpClient, IConfiguration configuration)
{
    private readonly string? _supabaseUrl = configuration["Supabase:Url"]?.TrimEnd('/');
    private readonly string? _publishableKey = configuration["Supabase:PublishableKey"];

    public bool IsConfigured => !string.IsNullOrWhiteSpace(_supabaseUrl)
        && !string.IsNullOrWhiteSpace(_publishableKey);

    public Task<HttpResponseMessage> ListAsync(string mode, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Get,
            $"workspaces?select=id,user_id,mode,name,progress,created_at,updated_at&mode=eq.{Uri.EscapeDataString(mode)}&order=created_at.asc",
            token, cancellationToken);

    public Task<HttpResponseMessage> GetAsync(Guid id, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Get,
            $"workspaces?select=id,user_id,mode,name,progress,created_at,updated_at&id=eq.{id}",
            token, cancellationToken);

    public Task<HttpResponseMessage> CreateAsync(string mode, string name, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Post, "workspaces?select=id,user_id,mode,name,progress,created_at,updated_at",
            token, cancellationToken, new { mode, name }, "return=representation");

    public Task<HttpResponseMessage> SaveProgressAsync(Guid id, JsonElement progress, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Patch, $"workspaces?id=eq.{id}", token, cancellationToken,
            new { progress }, "return=representation");

    public Task<HttpResponseMessage> DeleteAsync(Guid id, string token, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Delete, $"workspaces?id=eq.{id}", token, cancellationToken);

    private async Task<HttpResponseMessage> SendAsync(
        HttpMethod method,
        string path,
        string token,
        CancellationToken cancellationToken,
        object? body = null,
        string? prefer = null)
    {
        if (!IsConfigured)
        {
            throw new InvalidOperationException("Supabase is not configured for the API.");
        }

        using var request = new HttpRequestMessage(method, $"{_supabaseUrl}/rest/v1/{path}");
        request.Headers.TryAddWithoutValidation("apikey", _publishableKey);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (prefer is not null)
        {
            request.Headers.TryAddWithoutValidation("Prefer", prefer);
        }
        if (body is not null)
        {
            request.Content = JsonContent.Create(body);
        }

        return await httpClient.SendAsync(request, cancellationToken);
    }
}
