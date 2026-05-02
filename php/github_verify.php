<?php

function parseGitHubUrl($url) {
    preg_match('/github\.com\/([^\/]+)\/([^\/]+?)(?:\.git)?(?:\/|$)/', $url, $matches);
    if (count($matches) < 3) {
        return null;
    }
    return array("owner" => $matches[1], "repo" => $matches[2]);
}

function githubApiGet($endpoint) {
    $url = "https://api.github.com" . $endpoint;

    $ch = curl_init();
    curl_setopt($ch, CURLOPT_URL, $url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_HTTPHEADER, array(
        "Accept: application/vnd.github.v3+json",
        "User-Agent: SkillProof-App"
    ));
    curl_setopt($ch, CURLOPT_TIMEOUT, 10);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);

    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($httpCode != 200 || $response === false) {
        return null;
    }

    return json_decode($response, true);
}


function checkOwnership($repoData, $githubUsername) {
    if (!$repoData) {
        return array("score" => 0, "detail" => "Repository not accessible");
    }

    if (strtolower($repoData["owner"]["login"]) == strtolower($githubUsername)) {
        return array("score" => 30, "detail" => "✓ Repository owner confirmed");
    }
    return array("score" => 0, "detail" => "✗ Not repository owner");
}


function checkContributionDepth($owner, $repo, $githubUsername) {
    $contributors = githubApiGet("/repos/$owner/$repo/contributors?per_page=100");

    if (!$contributors || !is_array($contributors)) {
        return array("score" => 0, "detail" => "Could not verify contributors", "depth" => 0);
    }

    $totalContributions = 0;
    $userContributions  = 0;

    foreach ($contributors as $c) {
        $contributions = isset($c["contributions"]) ? intval($c["contributions"]) : 0;
        $totalContributions += $contributions;
        if (strtolower($c["login"]) == strtolower($githubUsername)) {
            $userContributions = $contributions;
        }
    }

    if ($totalContributions == 0 || $userContributions == 0) {
        return array("score" => 0, "detail" => "✗ Not listed as contributor", "depth" => 0);
    }

    $depthRatio = $userContributions / $totalContributions;
    $score = round($depthRatio * 20);
    $pct = round($depthRatio * 100);

    $label = $pct >= 80 ? "Primary contributor" : ($pct >= 40 ? "Major contributor" : "Minor contributor");

    return array(
        "score"  => $score,
        "detail" => "✓ $label ({$pct}% of contributions)",
        "depth"  => $pct
    );
}


function analyzeCommitConsistency($owner, $repo, $githubUsername) {
    $allCommits  = githubApiGet("/repos/$owner/$repo/commits?per_page=100");
    $userCommits = githubApiGet("/repos/$owner/$repo/commits?per_page=100&author=$githubUsername");

    if (!$allCommits || !is_array($allCommits) || count($allCommits) == 0) {
        return array("score" => 0, "ratio" => 0, "recency_score" => 0, "detail" => "No commits found");
    }

    $totalCount = count($allCommits);
    $userCount  = is_array($userCommits) ? count($userCommits) : 0;

    $ratio = $userCount / $totalCount;
    if ($ratio > 1) $ratio = 1;
    $ratioScore = round($ratio * 12);
    $pct = round($ratio * 100);

    $recencyScore = 0;
    if ($userCommits && is_array($userCommits) && count($userCommits) > 0) {
        $latestCommitDate = isset($userCommits[0]["commit"]["committer"]["date"]) 
            ? $userCommits[0]["commit"]["committer"]["date"] 
            : null;

        if ($latestCommitDate) {
            $commitTime = strtotime($latestCommitDate);
            $monthsAgo  = (time() - $commitTime) / (30 * 24 * 3600);

            if ($monthsAgo <= 3) {
                $recencyScore = 8;  // Very recent
            } else if ($monthsAgo <= 6) {
                $recencyScore = 6;  // Recent
            } else if ($monthsAgo <= 12) {
                $recencyScore = 4;  // Within a year
            } else if ($monthsAgo <= 24) {
                $recencyScore = 2;  // Stale
            }
        }
    }

    $totalScore = $ratioScore + $recencyScore;

    return array(
        "score"          => $totalScore,
        "ratio"          => $pct,
        "recency_score"  => $recencyScore,
        "detail"         => "{$pct}% commit ratio ({$userCount}/{$totalCount})" . ($recencyScore >= 6 ? " · Recent activity" : ($recencyScore > 0 ? " · Moderate activity" : " · Stale"))
    );
}


function checkRepoActivity($repoData) {
    if (!$repoData) {
        return array("score" => 0, "detail" => "Repository data unavailable");
    }

    $score = 0;
    $details = array();

    $pushedAt = isset($repoData["pushed_at"]) ? strtotime($repoData["pushed_at"]) : 0;
    if ($pushedAt > 0) {
        $monthsSincePush = (time() - $pushedAt) / (30 * 24 * 3600);

        if ($monthsSincePush <= 3) {
            $score += 10;
            $details[] = "✓ Active (pushed within 3 months)";
        } else if ($monthsSincePush <= 12) {
            $score += 7;
            $details[] = "~ Moderately active (pushed within a year)";
        } else if ($monthsSincePush <= 24) {
            $score += 3;
            $details[] = "⚠ Stale (last push >1 year ago)";
        } else {
            $details[] = "✗ Abandoned (last push >2 years ago)";
        }
    }

    $createdAt = isset($repoData["created_at"]) ? strtotime($repoData["created_at"]) : 0;
    if ($createdAt > 0 && $pushedAt > 0) {
        $ageMonths = (time() - $createdAt) / (30 * 24 * 3600);
        $activeSpan = ($pushedAt - $createdAt) / (30 * 24 * 3600);

        if ($ageMonths >= 6 && $activeSpan >= 3) {
            $score += 5;
            $details[] = "✓ Long-term project";
        } else if ($ageMonths >= 1) {
            $score += 2;
        }
    }

    return array(
        "score"  => min($score, 15),
        "detail" => implode(" · ", $details) ?: "No activity data"
    );
}


function checkDocumentation($repoData) {
    if (!$repoData) {
        return array("score" => 0, "detail" => "Repository data unavailable");
    }

    $score = 0;
    $signals = array();

    if (isset($repoData["description"]) && strlen(trim($repoData["description"])) > 10) {
        $score += 3;
        $signals[] = "description";
    }

    if (isset($repoData["topics"]) && is_array($repoData["topics"]) && count($repoData["topics"]) >= 2) {
        $score += 3;
        $signals[] = "topics";
    }

    if (isset($repoData["homepage"]) && strlen(trim($repoData["homepage"])) > 5) {
        $score += 2;
        $signals[] = "homepage";
    }

    if (isset($repoData["has_wiki"]) && $repoData["has_wiki"]) {
        $score += 2;
        $signals[] = "wiki";
    }

    if (isset($repoData["size"]) && intval($repoData["size"]) > 5) {
        $score += 5;
        $signals[] = "README";
    }

    $detail = count($signals) > 0 
        ? "✓ Documentation: " . implode(", ", $signals)
        : "✗ No documentation signals";

    return array(
        "score"  => min($score, 15),
        "detail" => $detail
    );
}


function computeVerificationScore($githubUrl, $githubUsername) {
    if (!$githubUsername || $githubUsername == "") {
        return array(
            "verification_score" => 0,
            "status"             => "UNVERIFIED",
            "ownership_score"    => 0,
            "contributor_score"  => 0,
            "commit_ratio"       => 0,
            "commit_recency_score" => 0,
            "repo_activity_score"  => 0,
            "documentation_score"  => 0,
            "is_fork"            => false,
            "details"            => array("No GitHub username linked to profile")
        );
    }

    $parsed = parseGitHubUrl($githubUrl);
    if (!$parsed) {
        return array(
            "verification_score" => 0,
            "status"             => "UNVERIFIED",
            "ownership_score"    => 0,
            "contributor_score"  => 0,
            "commit_ratio"       => 0,
            "commit_recency_score" => 0,
            "repo_activity_score"  => 0,
            "documentation_score"  => 0,
            "is_fork"            => false,
            "details"            => array("Invalid GitHub URL")
        );
    }

    $owner = $parsed["owner"];
    $repo  = $parsed["repo"];

    $repoData = githubApiGet("/repos/$owner/$repo");
    if (!$repoData) {
        return array(
            "verification_score" => 0,
            "status"             => "UNVERIFIED",
            "ownership_score"    => 0,
            "contributor_score"  => 0,
            "commit_ratio"       => 0,
            "commit_recency_score" => 0,
            "repo_activity_score"  => 0,
            "documentation_score"  => 0,
            "is_fork"            => false,
            "details"            => array("Repository not found on GitHub")
        );
    }

    $isFork = isset($repoData["fork"]) ? $repoData["fork"] : false;
    $lang   = isset($repoData["language"]) ? $repoData["language"] : "Unknown";
    $stars  = isset($repoData["stargazers_count"]) ? intval($repoData["stargazers_count"]) : 0;
    $forks  = isset($repoData["forks_count"]) ? intval($repoData["forks_count"]) : 0;

    $ownerResult       = checkOwnership($repoData, $githubUsername);
    $contributorResult = checkContributionDepth($owner, $repo, $githubUsername);
    $commitResult      = analyzeCommitConsistency($owner, $repo, $githubUsername);
    $activityResult    = checkRepoActivity($repoData);
    $docResult         = checkDocumentation($repoData);

    $totalScore = $ownerResult["score"]
                + $contributorResult["score"]
                + $commitResult["score"]
                + $activityResult["score"]
                + $docResult["score"];

    if ($isFork) {
        $totalScore -= 20;
        if ($totalScore < 0) $totalScore = 0;
    }
    if ($totalScore > 100) $totalScore = 100;

    if ($totalScore >= 70) $status = "VERIFIED";
    else if ($totalScore >= 40) $status = "PARTIAL";
    else $status = "UNVERIFIED";

    $details = array(
        "Primary Language: " . $lang,
        $ownerResult["detail"],
        $contributorResult["detail"],
        $commitResult["detail"],
        $activityResult["detail"],
        $docResult["detail"],
        "Repository Stats: " . $stars . " stars, " . $forks . " forks"
    );
    if ($isFork) {
        $details[] = "⚠ Fork penalty applied (-20 pts)";
    }

    return array(
        "verification_score"   => $totalScore,
        "status"               => $status,
        "ownership_score"      => $ownerResult["score"],
        "contributor_score"    => $contributorResult["score"],
        "commit_ratio"         => $commitResult["ratio"],
        "commit_recency_score" => $commitResult["recency_score"],
        "repo_activity_score"  => $activityResult["score"],
        "documentation_score"  => $docResult["score"],
        "is_fork"              => $isFork,
        "details"              => $details,
        "primary_language"     => $lang
    );
}
?>
