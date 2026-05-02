<?php

session_start();
header("Content-Type: application/json");
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type");
header("Access-Control-Allow-Methods: POST, OPTIONS");
header("Access-Control-Allow-Credentials: true");

if ($_SERVER["REQUEST_METHOD"] == "OPTIONS") {
    http_response_code(200);
    exit;
}

include "db.php";

$method = $_SERVER["REQUEST_METHOD"];
$action = isset($_GET["action"]) ? $_GET["action"] : "";

if ($action == "login" && $method == "POST") {
    $body = json_decode(file_get_contents("php://input"), true);

    $email    = isset($body["email"])    ? trim($body["email"])    : "";
    $password = isset($body["password"]) ? $body["password"]       : "";

    if ($email == "" || $password == "") {
        echo json_encode(array("success" => false, "message" => "Email and password required"));
        exit;
    }

    $query = $conn->prepare("SELECT id, name, email, password_hash, role, github_username, avatar_url, bio FROM users WHERE email=?");
    $query->bind_param("s", $email);
    $query->execute();
    $result = $query->get_result();
    $user   = $result->fetch_assoc();

    if (!$user || !password_verify($password, $user["password_hash"])) {
        echo json_encode(array("success" => false, "message" => "Invalid credentials"));
        exit;
    }

    $_SESSION["userId"] = $user["id"];
    $_SESSION["role"]   = $user["role"];
    $_SESSION["name"]   = $user["name"];
    $_SESSION["email"]  = $user["email"];

    echo json_encode(array(
        "success" => true,
        "message" => "Login successful",
        "user"    => array(
            "id"              => intval($user["id"]),
            "name"            => $user["name"],
            "email"           => $user["email"],
            "role"            => $user["role"],
            "github_username" => $user["github_username"],
            "avatar_url"      => $user["avatar_url"],
            "bio"             => $user["bio"]
        )
    ));
    exit;
}

if ($action == "register" && $method == "POST") {
    $body = json_decode(file_get_contents("php://input"), true);

    $name           = isset($body["name"])            ? trim($body["name"])            : "";
    $email          = isset($body["email"])           ? trim($body["email"])           : "";
    $password       = isset($body["password"])        ? $body["password"]              : "";
    $role           = isset($body["role"])            ? trim($body["role"])            : "applicant";
    $githubUsername = isset($body["github_username"]) ? trim($body["github_username"]) : "";

    if ($name == "" || $email == "" || $password == "") {
        echo json_encode(array("success" => false, "message" => "Name, email, and password are required"));
        exit;
    }

    $checkQuery = $conn->prepare("SELECT id FROM users WHERE email=?");
    $checkQuery->bind_param("s", $email);
    $checkQuery->execute();
    if ($checkQuery->get_result()->num_rows > 0) {
        echo json_encode(array("success" => false, "message" => "Email already registered"));
        exit;
    }

    $hashedPassword = password_hash($password, PASSWORD_DEFAULT);
    $avatarUrl      = "";

    if ($githubUsername != "") {
        $githubData = @file_get_contents("https://api.github.com/users/" . urlencode($githubUsername), false,
            stream_context_create(array("http" => array("header" => "User-Agent: SkillProof-App\r\n", "timeout" => 5)))
        );
        if ($githubData) {
            $parsed = json_decode($githubData, true);
            if (isset($parsed["avatar_url"])) {
                $avatarUrl = $parsed["avatar_url"];
            }
        }
    }

    $insertQuery = $conn->prepare("INSERT INTO users (name, email, password_hash, role, github_username, avatar_url) VALUES (?, ?, ?, ?, ?, ?)");
    $insertQuery->bind_param("ssssss", $name, $email, $hashedPassword, $role, $githubUsername, $avatarUrl);
    $insertQuery->execute();
    $newUserId = $conn->insert_id;

    $_SESSION["userId"] = $newUserId;
    $_SESSION["role"]   = $role;
    $_SESSION["name"]   = $name;
    $_SESSION["email"]  = $email;

    echo json_encode(array(
        "success" => true,
        "message" => "Registration successful",
        "user"    => array(
            "id"              => $newUserId,
            "name"            => $name,
            "email"           => $email,
            "role"            => $role,
            "github_username" => $githubUsername,
            "avatar_url"      => $avatarUrl,
            "bio"             => ""
        )
    ));
    exit;
}

if ($action == "logout") {
    session_destroy();
    echo json_encode(array("success" => true, "message" => "Logged out"));
    exit;
}

echo json_encode(array("success" => false, "message" => "Invalid action. Use login, register, or logout"));
mysqli_close($conn);
?>
