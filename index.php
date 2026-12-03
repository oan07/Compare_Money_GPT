<?php
require __DIR__.'/auth.php'; requireLogin();
$html = file_get_contents(__DIR__.'/views/app.html');
$html = preg_replace_callback('/(src|href)="([^"?]+\.(?:js|css))"/', function($match) {
    $path=__DIR__.'/'.$match[2];
    return is_file($path) ? $match[1].'="'.$match[2].'?v='.filemtime($path).'"' : $match[0];
}, $html);
echo str_replace('</head>', '<script>window.APP_CSRF='.json_encode($_SESSION['csrf']).';</script></head>', $html);
