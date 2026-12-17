package com.buukle.agent.superagent.repository;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.buukle.agent.superagent.domain.AgentEventDelivery;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

import java.time.LocalDateTime;
import java.util.List;

@Mapper
public interface AgentEventDeliveryMapper extends BaseMapper<AgentEventDelivery> {

    @Select("""
            SELECT * FROM agent_event_delivery
            WHERE status = 'PENDING'
              AND decision IN ('DIRECT', 'RELEVANT', 'PASS_THROUGH')
              AND (next_retry_at IS NULL OR next_retry_at <= now())
              AND delete_flag = FALSE
            ORDER BY id
            LIMIT #{limit}
            """)
    List<AgentEventDelivery> selectPending(@Param("limit") int limit);

    @Update("""
            UPDATE agent_event_delivery
            SET status = 'CLAIMED', claimed_at = now(), updated_at = now()
            WHERE id = #{id} AND status = 'PENDING' AND delete_flag = FALSE
            """)
    int claim(@Param("id") Long id);

    @Update("""
            UPDATE agent_event_delivery
            SET status = 'PENDING', attempts = attempts + 1,
                next_retry_at = #{nextRetryAt}, updated_at = now()
            WHERE id = #{id} AND status = 'CLAIMED' AND delete_flag = FALSE
            """)
    int release(@Param("id") Long id, @Param("nextRetryAt") LocalDateTime nextRetryAt);

    /** Keeps an offline device connection's delivery pending without a hot retry loop. */
    @Update("""
            UPDATE agent_event_delivery
            SET next_retry_at = #{nextRetryAt}, remark = #{remark}, updated_at = now()
            WHERE id = #{id} AND status = 'PENDING' AND delete_flag = FALSE
            """)
    int backoffPending(@Param("id") Long id, @Param("nextRetryAt") LocalDateTime nextRetryAt,
                       @Param("remark") String remark);

    /**
     * Terminal-fails a PENDING delivery that can never be consumed (agent removed,
     * archived or not configured). Without this the row is picked up forever by
     * the fallback poll every cycle, starving the batch and spamming the log.
     */
    @Update("""
            UPDATE agent_event_delivery
            SET status = 'FAILED', remark = #{remark}, next_retry_at = NULL, updated_at = now()
            WHERE id = #{id} AND status = 'PENDING' AND delete_flag = FALSE
            """)
    int failPending(@Param("id") Long id, @Param("remark") String remark);

    /**
     * Fair scan: one row per (agent, thread) so a busy conversation cannot consume the whole batch.
     */
    @Select("""
            SELECT d.super_agent_id AS agent_id,
                   e.thread_id AS thread_id,
                   COUNT(*) AS pending,
                   MIN(d.id) AS first_id
            FROM agent_event_delivery d
            JOIN agent_event e ON e.id = d.event_id
            WHERE d.status = 'PENDING'
              AND d.decision IN ('DIRECT', 'RELEVANT', 'PASS_THROUGH')
              AND (d.next_retry_at IS NULL OR d.next_retry_at <= now())
              AND d.delete_flag = FALSE
              AND e.delete_flag = FALSE
            GROUP BY d.super_agent_id, e.thread_id
            ORDER BY MIN(d.id)
            LIMIT #{limit}
            """)
    List<PendingDeliveryGroup> selectPendingGroups(@Param("limit") int limit);

    /** Pending deliveries of one group; the caller owns the (agent, thread) lock. */
    @Select("""
            SELECT d.* FROM agent_event_delivery d
            JOIN agent_event e ON e.id = d.event_id
            WHERE d.super_agent_id = #{agentId}
              AND e.thread_id = #{threadId}
              AND d.status = 'PENDING'
              AND d.decision IN ('DIRECT', 'RELEVANT', 'PASS_THROUGH')
              AND (d.next_retry_at IS NULL OR d.next_retry_at <= now())
              AND d.delete_flag = FALSE
              AND e.delete_flag = FALSE
            ORDER BY d.id
            LIMIT #{limit}
            """)
    List<AgentEventDelivery> selectPendingGroup(@Param("agentId") Long agentId,
                                                @Param("threadId") Long threadId,
                                                @Param("limit") int limit);

    /** Cancels all still-pending/claimed deliveries of one agent thread (user stop). */
    @Update("""
            UPDATE agent_event_delivery d
            SET status = 'FAILED', remark = #{remark}, next_retry_at = NULL, updated_at = now()
            FROM agent_event e
            WHERE d.event_id = e.id
              AND e.thread_id = #{threadId}
              AND d.status IN ('PENDING', 'CLAIMED')
              AND d.delete_flag = FALSE
            """)
    int cancelPendingByThread(@Param("threadId") Long threadId, @Param("remark") String remark);

    /** Recovers deliveries whose dispatcher died after claiming them. */
    @Update("""
            UPDATE agent_event_delivery
            SET status = 'PENDING',
                attempts = attempts + 1,
                next_retry_at = now(),
                updated_at = now()
            WHERE status = 'CLAIMED'
              AND claimed_at < #{before}
              AND delete_flag = FALSE
            """)
    int reclaimStaleClaims(@Param("before") LocalDateTime before);
}
