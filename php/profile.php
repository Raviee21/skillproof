<?php

session_start();
header("Content-Type: application/json");
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type");
header("Access-Control-Allow-Methods: GET, PUT, POST, OPTIONS");
header("Access-Control-Allow-Credentials: true");

if ($_SERVER["REQUEST_METHOD"] == "OPTIONS") {
    http_response_code(200);
    exit;
}

include "db.php";

$method       = $_SERVER["REQUEST_METHOD"];
$action       = isset($_GET["action"])  ? $_GET["action"]               : "";
$targetUserId = isset($_GET["user_id"]) ? intval($_GET["user_id"])      : 0;

if ($action == "view" && $method == "GET" && $targetUserId > 0) {
    include "auth_check.php";

    $viewerRole = $_SESSION["role"];
    if ($viewerRole != "recruiter") {
        echo json_encode(array("success" => false, "message" => "Only recruiters can view applicant profiles"));
        exit;
    }

    $userQuery = $conn->prepare("SELECT id, name, email, role, github_username, avatar_url, bio, created_at FROM users WHERE id=?");
    $userQuery->bind_param("i", $targetUserId);
    $userQuery->execute();
    $user = $userQuery->get_result()->fetch_assoc();

    if (!$user) {
        echo json_encode(array("success" => false, "message" => "User not found"));
        exit;
    }

    $skillStmt = $conn->prepare(
        "SELECT s.name, s.category, us.confidence, us.source
         FROM user_skills us
         JOIN skills s ON us.skill_id = s.id
         WHERE us.user_id=?
         ORDER BY us.confidence DESC"
    );
    $skillStmt->bind_param("i", $targetUserId);
    $skillStmt->execute();
    $skillQuery = $skillStmt->get_result();
    $userSkills = array();
    while ($row = mysqli_fetch_assoc($skillQuery)) {
        $row["confidence"] = floatval($row["confidence"]);
        $userSkills[] = $row;
    }
    $user["skills"] = $userSkills;

    $projStmt = $conn->prepare(
        "SELECT p.id, p.project_name, p.github_url, p.project_score, p.analyzed_at,
                pv.verification_score, pv.status AS verification_status,
                pv.ownership_score, pv.contributor_score, pv.commit_ratio
         FROM projects p
         LEFT JOIN project_verification pv ON pv.project_id = p.id
         WHERE p.user_id=?
         ORDER BY p.analyzed_at DESC"
    );
    $projStmt->bind_param("i", $targetUserId);
    $projStmt->execute();
    $projectQuery = $projStmt->get_result();
    $userProjects = array();
    while ($projectRow = mysqli_fetch_assoc($projectQuery)) {
        $projectRow["project_score"]      = floatval($projectRow["project_score"]);
        $projectRow["verification_score"] = floatval($projectRow["verification_score"]);
        $pid = intval($projectRow["id"]);
        $psStmt = $conn->prepare(
            "SELECT s.name, ps.confidence
             FROM project_skills ps
             JOIN skills s ON ps.skill_id = s.id
             WHERE ps.project_id=?
             ORDER BY ps.confidence DESC"
        );
        $psStmt->bind_param("i", $pid);
        $psStmt->execute();
        $projectSkillQuery = $psStmt->get_result();
        $projectSkills = array();
        while ($skillRow = mysqli_fetch_assoc($projectSkillQuery)) {
            $skillRow["confidence"] = floatval($skillRow["confidence"]);
            $projectSkills[] = $skillRow;
        }
        $projectRow["skills"] = $projectSkills;
        $userProjects[] = $projectRow;
    }
    $user["projects"] = $userProjects;

    $user["total_projects"]  = count($userProjects);
    $user["verified_count"]  = count(array_filter($userProjects, function($p) { return $p["verification_status"] === "VERIFIED"; }));
    $user["total_skills"]    = count($userSkills);

    $totalScore = 0;
    foreach ($userProjects as $p) $totalScore += $p["project_score"];
    $user["avg_project_score"] = count($userProjects) > 0 ? round($totalScore / count($userProjects)) : 0;

    $expStmt = $conn->prepare("SELECT * FROM experiences WHERE user_id=? ORDER BY start_date DESC");
    $expStmt->bind_param("i", $targetUserId);
    $expStmt->execute();
    $expQuery = $expStmt->get_result();
    $user["experiences"] = ($expQuery) ? mysqli_fetch_all($expQuery, MYSQLI_ASSOC) : array();

    $certStmt = $conn->prepare("SELECT * FROM certifications WHERE user_id=? ORDER BY issue_date DESC");
    $certStmt->bind_param("i", $targetUserId);
    $certStmt->execute();
    $certQuery = $certStmt->get_result();
    $user["certifications"] = ($certQuery) ? mysqli_fetch_all($certQuery, MYSQLI_ASSOC) : array();

    $completeness = 0;
    if ($user["avatar_url"])    $completeness += 15;  // Has avatar
    if ($user["bio"])           $completeness += 15;  // Has bio
    if ($user["github_username"]) $completeness += 15; // Has GitHub
    if (count($userProjects) >= 1)   $completeness += 20;  // Has projects
    if (count($userSkills) >= 3)     $completeness += 15;  // Has 3+ skills
    if (count($user["experiences"]) >= 1) $completeness += 10; // Has experience
    if (count($user["certifications"]) >= 1) $completeness += 10; // Has cert
    $user["profile_completeness"] = $completeness;

    echo json_encode(array("success" => true, "user" => $user));
    mysqli_close($conn);
    exit;
}

include "auth_check.php";
$loggedInUserId = $_SESSION["userId"];

if ($method == "GET") {
    $userQuery = $conn->prepare("SELECT id, name, email, role, github_username, avatar_url, bio, created_at FROM users WHERE id=?");
    $userQuery->bind_param("i", $loggedInUserId);
    $userQuery->execute();
    $user = $userQuery->get_result()->fetch_assoc();

    if (!$user) {
        echo json_encode(array("success" => false, "message" => "User not found"));
        exit;
    }

    $skillStmt = $conn->prepare(
        "SELECT s.name, s.category, us.confidence, us.source
         FROM user_skills us
         JOIN skills s ON us.skill_id = s.id
         WHERE us.user_id=?
         ORDER BY us.confidence DESC"
    );
    $skillStmt->bind_param("i", $loggedInUserId);
    $skillStmt->execute();
    $skillQuery = $skillStmt->get_result();
    $userSkills = array();
    while ($row = mysqli_fetch_assoc($skillQuery)) {
        $row["confidence"] = floatval($row["confidence"]);
        $userSkills[] = $row;
    }

    $projStmt = $conn->prepare(
        "SELECT p.id, p.project_score,
                pv.status AS verification_status
         FROM projects p
         LEFT JOIN project_verification pv ON pv.project_id = p.id
         WHERE p.user_id=?"
    );
    $projStmt->bind_param("i", $loggedInUserId);
    $projStmt->execute();
    $projectQuery = $projStmt->get_result();
    $userProjects = array();
    while ($projectRow = mysqli_fetch_assoc($projectQuery)) {
        $projectRow["project_score"] = floatval($projectRow["project_score"]);
        $userProjects[] = $projectRow;
    }

    $user["skills"]          = $userSkills;
    $user["projects"]        = $userProjects;
    $user["total_projects"]  = count($userProjects);
    $user["verified_count"]  = count(array_filter($userProjects, function($p) { return $p["verification_status"] === "VERIFIED"; }));
    $user["total_skills"]    = count($userSkills);

    $totalScore = 0;
    foreach ($userProjects as $p) $totalScore += $p["project_score"];
    $user["avg_project_score"] = count($userProjects) > 0 ? round($totalScore / count($userProjects)) : 0;

    $expStmt = $conn->prepare("SELECT * FROM experiences WHERE user_id=? ORDER BY start_date DESC");
    $expStmt->bind_param("i", $loggedInUserId);
    $expStmt->execute();
    $expQuery = $expStmt->get_result();
    $user["experiences"] = ($expQuery) ? mysqli_fetch_all($expQuery, MYSQLI_ASSOC) : array();

    $certStmt = $conn->prepare("SELECT * FROM certifications WHERE user_id=? ORDER BY issue_date DESC");
    $certStmt->bind_param("i", $loggedInUserId);
    $certStmt->execute();
    $certQuery = $certStmt->get_result();
    $user["certifications"] = ($certQuery) ? mysqli_fetch_all($certQuery, MYSQLI_ASSOC) : array();

    $completeness = 0;
    if ($user["avatar_url"])    $completeness += 15;
    if ($user["bio"])           $completeness += 15;
    if ($user["github_username"]) $completeness += 15;
    if (count($userProjects) >= 1)   $completeness += 20;
    if (count($userSkills) >= 3)     $completeness += 15;
    if (count($user["experiences"]) >= 1) $completeness += 10;
    if (count($user["certifications"]) >= 1) $completeness += 10;
    $user["profile_completeness"] = $completeness;

    echo json_encode(array("success" => true, "user" => $user));
    exit;
}

if ($method == "PUT") {
    $body = json_decode(file_get_contents("php://input"), true);

    $name           = isset($body["name"])            ? trim($body["name"])            : "";
    $githubUsername  = isset($body["github_username"]) ? trim($body["github_username"]) : "";
    $bio            = isset($body["bio"])             ? trim($body["bio"])             : "";

    $updateQuery = $conn->prepare("UPDATE users SET name=?, github_username=?, bio=? WHERE id=?");
    $updateQuery->bind_param("sssi", $name, $githubUsername, $bio, $loggedInUserId);
    $updateQuery->execute();

    echo json_encode(array("success" => true, "message" => "Profile updated"));
    exit;
}

if ($method == "POST" && $action == "upload_avatar") {
    if (!isset($_FILES["avatar"])) {
        echo json_encode(array("success" => false, "message" => "No file uploaded"));
        exit;
    }

    $uploadDir = "../uploads/avatars/";
    if (!file_exists($uploadDir)) {
        mkdir($uploadDir, 0777, true);
    }

    $file = $_FILES["avatar"];
    $ext = pathinfo($file["name"], PATHINFO_EXTENSION);
    $fileName = "avatar_" . $loggedInUserId . "_" . time() . "." . $ext;
    $targetFile = $uploadDir . $fileName;

    if (move_uploaded_file($file["tmp_name"], $targetFile)) {
        $avatarUrl = "uploads/avatars/" . $fileName;
        $updateQuery = $conn->prepare("UPDATE users SET avatar_url=? WHERE id=?");
        $updateQuery->bind_param("si", $avatarUrl, $loggedInUserId);
        $updateQuery->execute();

        echo json_encode(array("success" => true, "avatar_url" => $avatarUrl));
    } else {
        echo json_encode(array("success" => false, "message" => "Upload failed"));
    }
    exit;
}

if ($method == "POST" && $action == "add_experience") {
    $body = json_decode(file_get_contents("php://input"), true);
    $q = $conn->prepare("INSERT INTO experiences (user_id, title, company, location, start_date, end_date, description) VALUES (?, ?, ?, ?, ?, ?, ?)");
    $q->bind_param("issssss", $loggedInUserId, $body['title'], $body['company'], $body['location'], $body['start_date'], $body['end_date'], $body['description']);
    if ($q->execute()) echo json_encode(array("success" => true));
    else echo json_encode(array("success" => false, "message" => "Failed to add experience"));
    exit;
}

if ($method == "POST" && $action == "add_certification") {
    $body = json_decode(file_get_contents("php://input"), true);
    $q = $conn->prepare("INSERT INTO certifications (user_id, name, issuing_organization, issue_date, expiration_date, credential_id, credential_url) VALUES (?, ?, ?, ?, ?, ?, ?)");
    $q->bind_param("issssss", $loggedInUserId, $body['name'], $body['issuing_organization'], $body['issue_date'], $body['expiration_date'], $body['credential_id'], $body['credential_url']);
    if ($q->execute()) echo json_encode(array("success" => true));
    else echo json_encode(array("success" => false, "message" => "Failed to add certification"));
    exit;
}

if ($method == "POST") {
    $body = json_decode(file_get_contents("php://input"), true);
    $newSkills = isset($body["skills"]) ? $body["skills"] : array();

    if (count($newSkills) == 0) {
        echo json_encode(array("success" => false, "message" => "No skills provided"));
        exit;
    }

    $addedCount = 0;
    foreach ($newSkills as $skill) {
        $skillName       = isset($skill["name"])       ? trim($skill["name"])            : "";
        $skillConfidence = isset($skill["confidence"]) ? intval($skill["confidence"])    : 80;
        if ($skillName == "") continue;

        $insSkill = $conn->prepare("INSERT IGNORE INTO skills (name) VALUES (?)");
        $insSkill->bind_param("s", $skillName);
        $insSkill->execute();

        $findSkill = $conn->prepare("SELECT id FROM skills WHERE name=?");
        $findSkill->bind_param("s", $skillName);
        $findSkill->execute();
        $skillRow = $findSkill->get_result()->fetch_assoc();
        $skillId  = $skillRow["id"];

        $manualSource = 'manual';
        $linkStmt = $conn->prepare(
            "INSERT INTO user_skills (user_id, skill_id, confidence, source)
             VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE 
                confidence = GREATEST(confidence, VALUES(confidence)),
                source = IF(source = 'ai_analyzed', 'aggregated', source)"
        );
        $linkStmt->bind_param("iiis", $loggedInUserId, $skillId, $skillConfidence, $manualSource);
        $linkStmt->execute();
        $addedCount++;
    }

    echo json_encode(array(
        "success" => true,
        "message" => $addedCount . " skill(s) saved"
    ));
    exit;
}

echo json_encode(array("success" => false, "message" => "Invalid request method"));
mysqli_close($conn);
?>
