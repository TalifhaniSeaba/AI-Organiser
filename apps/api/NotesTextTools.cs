using System.Text.RegularExpressions;

namespace AIOrganiser.Api;

public static partial class NotesTextTools
{
    public static string Tidy(string content)
    {
        var lines = content.Replace("\r\n", "\n", StringComparison.Ordinal)
            .Replace('\r', '\n')
            .Split('\n')
            .Select(line => WhitespaceRegex().Replace(line.Replace('\t', ' '), " ").Trim())
            .ToArray();
        var tidyLines = new List<string>();
        var previousWasBlank = true;
        foreach (var line in lines)
        {
            var isBlank = line.Length == 0;
            if (!isBlank || !previousWasBlank) tidyLines.Add(line);
            previousWasBlank = isBlank;
        }

        while (tidyLines.Count > 0 && tidyLines[^1].Length == 0) tidyLines.RemoveAt(tidyLines.Count - 1);
        return string.Join(Environment.NewLine, tidyLines);
    }

    [GeneratedRegex(@"\s+")]
    private static partial Regex WhitespaceRegex();
}

public sealed record NoteText(string Title, string Content);
