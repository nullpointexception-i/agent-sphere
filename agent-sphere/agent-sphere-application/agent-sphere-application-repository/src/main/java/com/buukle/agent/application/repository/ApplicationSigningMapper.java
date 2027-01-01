package com.buukle.agent.application.repository;

import com.buukle.agent.application.domain.BizApplicationSigning;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

@Mapper
public interface ApplicationSigningMapper {
    @Select("""
            SELECT * FROM biz_application_service_signing
            WHERE application_id=#{applicationId} AND NOT delete_flag
            """)
    BizApplicationSigning find(Long applicationId);

    @Select("""
            SELECT s.*
            FROM biz_application_service_signing s
            JOIN biz_application a ON a.id=s.application_id
            WHERE s.service_name=#{serviceName} AND NOT s.delete_flag AND NOT a.delete_flag
              AND s.status='ACTIVE' AND a.status='ACTIVE' AND a.app_type='EXTERNAL'
            """)
    BizApplicationSigning active(String serviceName);

    @Insert("""
            INSERT INTO biz_application_service_signing
            (application_id, service_name, status, hmac_ciphertext, created_by, updated_by)
            VALUES (#{applicationId}, #{serviceName}, #{status}, #{hmacCiphertext}, #{updatedBy}, #{updatedBy})
            ON CONFLICT (application_id) WHERE NOT delete_flag DO NOTHING
            """)
    int insert(BizApplicationSigning signing);

    @Update("""
            UPDATE biz_application_service_signing
            SET status=#{status}, hmac_ciphertext=#{hmacCiphertext},
                updated_by=#{updatedBy},
                updated_at=now(), revision=revision+1
            WHERE application_id=#{applicationId} AND revision=#{revision}
              AND NOT delete_flag
            """)
    int update(BizApplicationSigning signing);
}
