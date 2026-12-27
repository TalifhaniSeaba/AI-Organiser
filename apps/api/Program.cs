using AIOrganiser.Api;
using System.Text.Json;

var builder = WebApplication.CreateBuilder(args);

// Keep local `dotnet run` on the same port that the web client and Compose use.
if (string.IsNullOrWhiteSpace(builder.Configuration["urls"]))
{
    builder.WebHost.UseUrls("http://0.0.0.0:8080");
}

var allowedOrigins = builder.Configuration["AllowedOrigins"]?
    .Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
    ?? ["http://localhost:3000"];

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.WithOrigins(allowedOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod());
});
builder.Services.AddHttpClient<WorkspaceStore>();

var app = builder.Build();
app.UseCors();

app.MapGet("/health", () => Results.Ok(new
{
    status = "healthy",
    service = "ai-organiser-api"
}));

app.MapGet("/api/workspaces", async (
    HttpContext context,
    string mode,
    WorkspaceStore store,
    CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    if (mode is not ("school" or "work")) return Results.BadRequest("Mode must be school or work.");
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();

    using var response = await store.ListAsync(mode, token, cancellationToken);
    return await ForwardResponse(response);
});

app.MapPost("/api/workspaces", async (
    HttpContext context,
    CreateWorkspaceRequest request,
    WorkspaceStore store,
    CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    if (request.Mode is not ("school" or "work")) return Results.BadRequest("Mode must be school or work.");
    if (string.IsNullOrWhiteSpace(request.Name)) return Results.BadRequest("Workspace name is required.");
    var name = request.Name.Trim();
    if (name.Length is < 1 or > 80) return Results.BadRequest("Workspace names must be between 1 and 80 characters.");
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();

    using var response = await store.CreateAsync(request.Mode, name, token, cancellationToken);
    return await ForwardResponse(response);
});

app.MapGet("/api/workspaces/{id:guid}", async (
    HttpContext context,
    Guid id,
    WorkspaceStore store,
    CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();

    using var response = await store.GetAsync(id, token, cancellationToken);
    if (!response.IsSuccessStatusCode) return await ForwardResponse(response);
    var body = await response.Content.ReadFromJsonAsync<JsonElement[]>(cancellationToken);
    return body is { Length: > 0 }
        ? Results.Json(body[0])
        : Results.NotFound();
});

app.MapPatch("/api/workspaces/{id:guid}/progress", async (
    HttpContext context,
    Guid id,
    SaveProgressRequest request,
    WorkspaceStore store,
    CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    if (request.Progress.ValueKind is not JsonValueKind.Object)
        return Results.BadRequest("Progress must be a JSON object.");
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();

    using var response = await store.SaveProgressAsync(id, request.Progress, token, cancellationToken);
    return await ForwardResponse(response);
});

app.MapDelete("/api/workspaces/{id:guid}", async (
    HttpContext context,
    Guid id,
    WorkspaceStore store,
    CancellationToken cancellationToken) =>
{
    if (!store.IsConfigured) return SupabaseConfigurationProblem();
    var token = GetBearerToken(context);
    if (token is null) return Results.Unauthorized();

    using var response = await store.DeleteAsync(id, token, cancellationToken);
    if (response.StatusCode == System.Net.HttpStatusCode.BadRequest)
        return Results.Conflict("Keep at least one workspace in each mode.");
    return response.IsSuccessStatusCode ? Results.NoContent() : await ForwardResponse(response);
});

app.Run();

static string? GetBearerToken(HttpContext context)
{
    var authorization = context.Request.Headers.Authorization.ToString();
    return authorization.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)
        ? authorization[7..].Trim()
        : null;
}

static async Task<IResult> ForwardResponse(HttpResponseMessage response)
{
    var body = await response.Content.ReadAsStringAsync();
    var contentType = response.Content.Headers.ContentType?.MediaType ?? "application/json";
    return Results.Content(body, contentType, statusCode: (int)response.StatusCode);
}

static IResult SupabaseConfigurationProblem() => Results.Problem(
    "The ASP.NET Core API is missing Supabase settings. Set Supabase__Url and Supabase__PublishableKey in the API process environment, then restart it.",
    statusCode: 503);

public sealed record CreateWorkspaceRequest(string Mode, string Name);
public sealed record SaveProgressRequest(JsonElement Progress);

public partial class Program { }
