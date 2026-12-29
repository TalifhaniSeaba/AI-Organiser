using System.Diagnostics;
using System.ComponentModel;
using System.Text.RegularExpressions;

namespace AIOrganiser.Api;

public sealed class DocumentTextExtractor
{
    private const long MaximumUploadBytes = 15 * 1024 * 1024;
    private const int MaximumPdfPages = 40;

    public IReadOnlyList<string> GetMissingTools()
    {
        var requiredTools = new[] { "pdfinfo", "pdftotext", "pdftoppm", "tesseract" };
        var searchPaths = (Environment.GetEnvironmentVariable("PATH") ?? "")
            .Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        return requiredTools
            .Where(tool => !searchPaths.Any(directory => File.Exists(Path.Combine(directory, tool))))
            .ToArray();
    }

    public async Task<ExtractedDocument> ExtractAsync(
        IFormFile file,
        CancellationToken cancellationToken)
    {
        if (file.Length is <= 0 or > MaximumUploadBytes)
        {
            throw new InvalidDataException("Choose a file smaller than 15 MB.");
        }

        var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (extension is not (".pdf" or ".png" or ".jpg" or ".jpeg" or ".tif" or ".tiff" or ".bmp"))
        {
            throw new InvalidDataException("Upload a PDF or an image (PNG, JPEG, TIFF, or BMP).");
        }

        var workDirectory = Path.Combine(Path.GetTempPath(), $"focus-flow-{Guid.NewGuid():N}");
        Directory.CreateDirectory(workDirectory);
        var inputPath = Path.Combine(workDirectory, $"source{extension}");

        try
        {
            await using (var destination = File.Create(inputPath))
            {
                await file.CopyToAsync(destination, cancellationToken);
            }

            var text = extension == ".pdf"
                ? await ExtractPdfAsync(inputPath, workDirectory, cancellationToken)
                : await RunTesseractAsync(inputPath, cancellationToken);

            if (string.IsNullOrWhiteSpace(text))
            {
                throw new InvalidDataException("No readable text was found. Try a clearer image or type the notes in the editor.");
            }
            if (text.Length > 100_000)
            {
                throw new InvalidDataException("This file contains more than 100,000 characters. Split it into smaller files and upload them separately.");
            }

            return new ExtractedDocument(text.Trim(), extension == ".pdf" ? "pdf" : "image");
        }
        catch (InvalidDataException)
        {
            throw;
        }
        catch (Win32Exception exception)
        {
            throw new DocumentToolsUnavailableException(
                "Document reading tools are missing on this machine. Install Poppler and Tesseract, then restart the API.", exception);
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            throw new InvalidDataException(
                "This file could not be read. Check that it is a valid PDF or image and try again.", exception);
        }
        finally
        {
            try { Directory.Delete(workDirectory, recursive: true); }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
    }

    private static async Task<string> ExtractPdfAsync(
        string inputPath,
        string workDirectory,
        CancellationToken cancellationToken)
    {
        var info = await RunProcessAsync("pdfinfo", [inputPath], cancellationToken);
        var pageCountMatch = Regex.Match(info, @"(?m)^Pages:\s+(\d+)\s*$");
        if (!pageCountMatch.Success || !int.TryParse(pageCountMatch.Groups[1].Value, out var pageCount))
        {
            throw new InvalidDataException("This PDF could not be read.");
        }
        if (pageCount is < 1 or > MaximumPdfPages)
        {
            throw new InvalidDataException($"PDFs must have between 1 and {MaximumPdfPages} pages.");
        }

        var pageText = new List<string>(pageCount);
        for (var pageNumber = 1; pageNumber <= pageCount; pageNumber++)
        {
            pageText.Add((await RunProcessAsync("pdftotext", [
                "-f", pageNumber.ToString(), "-l", pageNumber.ToString(), "-layout", inputPath, "-"
            ], cancellationToken)).Trim());
        }

        var pagesNeedingOcr = pageText
            .Select((text, index) => (text, index))
            .Where(page => page.text.Length < 24)
            .Select(page => page.index + 1)
            .ToArray();
        if (pagesNeedingOcr.Length == 0) return string.Join("\n\n", pageText);

        var imagePrefix = Path.Combine(workDirectory, "page");
        foreach (var pageNumber in pagesNeedingOcr)
        {
            await RunProcessAsync("pdftoppm", [
                "-f", pageNumber.ToString(), "-l", pageNumber.ToString(),
                "-r", "180", "-singlefile", "-png", inputPath,
                $"{imagePrefix}-{pageNumber}"
            ], cancellationToken);

            var imagePath = $"{imagePrefix}-{pageNumber}.png";
            pageText[pageNumber - 1] = await RunTesseractAsync(imagePath, cancellationToken);
        }

        return string.Join("\n\n", pageText);
    }

    private static async Task<string> RunTesseractAsync(string imagePath, CancellationToken cancellationToken) =>
        await RunProcessAsync("tesseract", [imagePath, "stdout", "-l", "eng", "--psm", "6"], cancellationToken);

    private static async Task<string> RunProcessAsync(
        string executable,
        IReadOnlyList<string> arguments,
        CancellationToken cancellationToken)
    {
        var startInfo = new ProcessStartInfo(executable)
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
            CreateNoWindow = true
        };
        foreach (var argument in arguments) startInfo.ArgumentList.Add(argument);

        using var process = Process.Start(startInfo)
            ?? throw new InvalidOperationException($"Could not start {executable}.");
        var standardOutput = process.StandardOutput.ReadToEndAsync(cancellationToken);
        var standardError = process.StandardError.ReadToEndAsync(cancellationToken);
        await process.WaitForExitAsync(cancellationToken);
        var output = await standardOutput;
        var error = await standardError;
        if (process.ExitCode != 0)
        {
            throw new InvalidOperationException($"{executable} failed: {error}");
        }

        return output;
    }
}

public sealed record ExtractedDocument(string Text, string SourceType);
public sealed class DocumentToolsUnavailableException(string message, Exception? innerException = null)
    : Exception(message, innerException);
