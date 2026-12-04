package com.buukle.agent.device.controller;

import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.constant.FileStoreBizKeys;
import com.buukle.agent.common.file.FileStorePort;
import com.buukle.agent.common.file.StoredFile;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.device.dtvo.dto.DeviceToolArtifactUploadDTO;
import com.buukle.agent.device.dtvo.vo.DeviceToolArtifactVO;
import com.buukle.agent.device.service.DeviceConnectionAuthInterceptor;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Base64;
import java.util.Set;
import java.util.UUID;

/** Device-token artifact upload used by desktop local tools. */
@RestController
@RequestMapping(ApiPrefix.V1 + "/devices/me/artifacts")
@RequiredArgsConstructor
public class DeviceToolArtifactController extends BaseController {

    private static final long MAX_ARTIFACT_BYTES = 8L * 1024 * 1024;
    private static final Set<String> ALLOWED_TYPES = Set.of(
            "image/png", "image/jpeg", "image/webp");

    private final FileStorePort fileStorePort;

    @PostMapping
    public ResponseEntity<?> upload(
            @RequestAttribute(DeviceConnectionAuthInterceptor.CONNECTION_ATTR) Long connectionId,
            @RequestBody DeviceToolArtifactUploadDTO body) {
        if (body == null || body.getBase64() == null || body.getBase64().isBlank()) {
            return ResponseEntity.badRequest().body("base64 is required");
        }
        String contentType = body.getContentType() == null ? "" : body.getContentType().trim().toLowerCase();
        if (!ALLOWED_TYPES.contains(contentType)) {
            return ResponseEntity.status(HttpStatus.UNSUPPORTED_MEDIA_TYPE)
                    .body("unsupported artifact content type: " + contentType);
        }
        byte[] content;
        try {
            content = Base64.getDecoder().decode(body.getBase64());
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body("invalid base64");
        }
        if (content.length == 0 || content.length > MAX_ARTIFACT_BYTES) {
            return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE)
                    .body("artifact must be between 1 byte and 8 MB");
        }
        String fileKey = UUID.randomUUID().toString();
        String fileName = body.getFileName() == null || body.getFileName().isBlank()
                ? fileKey + extension(contentType) : body.getFileName().trim();
        StoredFile stored = fileStorePort.save(
                FileStoreBizKeys.LOCAL_TOOL_ARTIFACT + ":" + connectionId,
                fileKey, fileName, contentType, content);
        DeviceToolArtifactVO vo = new DeviceToolArtifactVO();
        vo.setFileKey(stored.fileKey());
        vo.setFileName(stored.fileName());
        vo.setContentType(stored.contentType());
        vo.setSizeBytes(stored.sizeBytes());
        return ok(vo);
    }

    private static String extension(String contentType) {
        return switch (contentType) {
            case "image/png" -> ".png";
            case "image/webp" -> ".webp";
            default -> ".jpg";
        };
    }
}
