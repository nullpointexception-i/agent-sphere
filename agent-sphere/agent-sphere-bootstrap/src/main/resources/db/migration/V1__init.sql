-- ============================================================
-- AgentSphere consolidated Flyway baseline (V1).
--
-- Schema source: production PostgreSQL 16 database schema (2026-12-23),
-- excluding Flyway history, migration backup tables and backup-only tables.
-- Built-in resource DML is included at the end of this file.
-- Session/runtime data and tenant business data are intentionally not seeded.
-- Subsequent migrations start at V2.
-- ============================================================

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: update_updated_at_column(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_updated_at_column() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: agent_api_key; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_api_key (
    id bigint NOT NULL,
    provider_id bigint NOT NULL,
    alias character varying(128),
    key_value text DEFAULT ''::text NOT NULL,
    expires_at timestamp without time zone,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    encrypted character varying(3) DEFAULT 'NO'::character varying NOT NULL,
    owner_scope character varying(16) DEFAULT 'USER'::character varying NOT NULL
);


--
-- Name: agent_api_key_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_api_key_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_api_key_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_api_key_id_seq OWNED BY public.agent_api_key.id;


--
-- Name: agent_background_job; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_background_job (
    id bigint NOT NULL,
    job_id character varying(64) NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    session_id bigint NOT NULL,
    run_id bigint NOT NULL,
    call_id character varying(128) NOT NULL,
    tool_name character varying(128) NOT NULL,
    display_name_cn character varying(255),
    display_name_en character varying(255),
    channel character varying(32) NOT NULL,
    connection_id bigint,
    device_id bigint,
    tool_id bigint,
    arguments_json text,
    recovery_json text,
    status character varying(24) DEFAULT 'RUNNING'::character varying NOT NULL,
    result_json text,
    result_summary text,
    error_code character varying(64),
    error_message text,
    deadline_at timestamp without time zone,
    started_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    finished_at timestamp without time zone,
    cancel_requested_at timestamp without time zone,
    owner_instance character varying(128),
    notification_id character varying(64),
    attempts integer DEFAULT 0 NOT NULL,
    last_error text,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64) DEFAULT ''::character varying NOT NULL,
    updated_by character varying(64) DEFAULT ''::character varying NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    delivery_mode character varying(16) DEFAULT 'BACKGROUND'::character varying NOT NULL,
    backgrounded_at timestamp without time zone
);


--
-- Name: agent_background_job_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_background_job_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_background_job_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_background_job_id_seq OWNED BY public.agent_background_job.id;


--
-- Name: agent_channel_binding; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_channel_binding (
    id bigint NOT NULL,
    tenant_id bigint,
    super_agent_id bigint,
    channel_type character varying(32) NOT NULL,
    name character varying(128) NOT NULL,
    credential_ref character varying(128),
    inbound_token_hash character varying(128),
    config jsonb,
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: agent_channel_binding_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_channel_binding_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_channel_binding_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_channel_binding_id_seq OWNED BY public.agent_channel_binding.id;


--
-- Name: agent_chat_share; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_chat_share (
    id bigint NOT NULL,
    share_token character varying(64) NOT NULL,
    session_id bigint NOT NULL,
    anchor_run_id bigint NOT NULL,
    run_count integer DEFAULT 3 NOT NULL,
    created_by character varying(100),
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL
);


--
-- Name: agent_chat_share_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_chat_share_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_chat_share_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_chat_share_id_seq OWNED BY public.agent_chat_share.id;


--
-- Name: agent_compact_record; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_compact_record (
    id bigint NOT NULL,
    session_id bigint NOT NULL,
    status character varying(30) DEFAULT 'PENDING'::character varying NOT NULL,
    summary_before text,
    summary_after text,
    token_count bigint,
    compacted_upto_run_id bigint DEFAULT 0,
    error_message text,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    run_id bigint,
    tail_json text
);


--
-- Name: agent_compact_record_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_compact_record_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_compact_record_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_compact_record_id_seq OWNED BY public.agent_compact_record.id;


--
-- Name: agent_completions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_completions (
    id bigint NOT NULL,
    name character varying(200) DEFAULT ''::character varying NOT NULL,
    description text,
    model_route_id bigint,
    active_prompt_id bigint,
    input_schema jsonb,
    output_schema jsonb,
    config jsonb,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    remark character varying(500),
    business_type character varying(64),
    owner_scope character varying(16) DEFAULT 'ENTERPRISE'::character varying NOT NULL
);


--
-- Name: agent_completions_call; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_completions_call (
    id bigint NOT NULL,
    completions_id bigint,
    prompt_id bigint,
    input jsonb,
    output text,
    model character varying(200),
    usage jsonb,
    status character varying(20) DEFAULT 'SUCCESS'::character varying NOT NULL,
    cost numeric(14,6),
    caller character varying(200),
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    remark character varying(500),
    updated_by character varying(100),
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    caller_tenant_id bigint
);


--
-- Name: agent_completions_call_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_completions_call_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_completions_call_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_completions_call_id_seq OWNED BY public.agent_completions_call.id;


--
-- Name: agent_completions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_completions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_completions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_completions_id_seq OWNED BY public.agent_completions.id;


--
-- Name: agent_completions_prompt; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_completions_prompt (
    id bigint NOT NULL,
    completions_id bigint NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    prompt_system text,
    prompt_user text,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    remark character varying(500)
);


--
-- Name: agent_completions_prompt_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_completions_prompt_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_completions_prompt_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_completions_prompt_id_seq OWNED BY public.agent_completions_prompt.id;


--
-- Name: agent_device; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_device (
    id bigint NOT NULL,
    tenant_id bigint,
    owner_user_id bigint,
    device_key character varying(128),
    name character varying(255),
    os character varying(64),
    arch character varying(64),
    status character varying(32),
    last_seen_at timestamp without time zone,
    remark character varying(512),
    delete_flag boolean DEFAULT false,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone,
    updated_at timestamp without time zone,
    token_hash character varying(128),
    token_prefix character varying(16),
    tool_authorization character varying(16) DEFAULT 'PROMPT'::character varying NOT NULL
);


--
-- Name: agent_device_browser_bookmark; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_device_browser_bookmark (
    id bigint NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    owner_user_id bigint NOT NULL,
    device_id bigint,
    connection_id bigint,
    client_bookmark_id character varying(64) NOT NULL,
    url text NOT NULL,
    url_hash character varying(64) NOT NULL,
    title character varying(500),
    favicon_url text,
    folder character varying(128),
    sort_order integer DEFAULT 0 NOT NULL,
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64) DEFAULT ''::character varying NOT NULL,
    updated_by character varying(64) DEFAULT ''::character varying NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: agent_device_browser_bookmark_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_device_browser_bookmark_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_device_browser_bookmark_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_device_browser_bookmark_id_seq OWNED BY public.agent_device_browser_bookmark.id;


--
-- Name: agent_device_browser_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_device_browser_history (
    id bigint NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    owner_user_id bigint NOT NULL,
    device_id bigint NOT NULL,
    connection_id bigint,
    client_entry_id character varying(64) NOT NULL,
    url text NOT NULL,
    url_hash character varying(64) NOT NULL,
    title character varying(500),
    favicon_url text,
    visited_at timestamp without time zone NOT NULL,
    source character varying(32) DEFAULT 'DESKTOP_EMBEDDED'::character varying NOT NULL,
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64) DEFAULT ''::character varying NOT NULL,
    updated_by character varying(64) DEFAULT ''::character varying NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    visited_by character varying(16) DEFAULT 'USER'::character varying NOT NULL
);


--
-- Name: agent_device_browser_history_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_device_browser_history_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_device_browser_history_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_device_browser_history_id_seq OWNED BY public.agent_device_browser_history.id;


--
-- Name: agent_device_connection; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_device_connection (
    id bigint NOT NULL,
    tenant_id bigint,
    owner_user_id bigint NOT NULL,
    name character varying(128) NOT NULL,
    connection_kind character varying(32) NOT NULL,
    device_key character varying(64) NOT NULL,
    token_hash character varying(128) NOT NULL,
    token_prefix character varying(16),
    os character varying(32),
    arch character varying(32),
    app_version character varying(32),
    runtime_version character varying(32),
    capabilities jsonb,
    config jsonb,
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    last_seen_at timestamp without time zone,
    last_ip character varying(64),
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    device_id bigint,
    driver_state character varying(32),
    driver_version character varying(64),
    driver_message character varying(512)
);


--
-- Name: agent_device_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_device_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_device_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_device_id_seq OWNED BY public.agent_device.id;


--
-- Name: agent_device_session; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_device_session (
    id bigint NOT NULL,
    tenant_id bigint,
    super_agent_id bigint NOT NULL,
    thread_id bigint NOT NULL,
    connection_id bigint,
    session_ref character varying(256),
    last_seq bigint DEFAULT 0,
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    device_id bigint,
    session_id bigint
);


--
-- Name: agent_device_task; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_device_task (
    id bigint NOT NULL,
    tenant_id bigint,
    super_agent_id bigint NOT NULL,
    connection_id bigint NOT NULL,
    thread_id bigint NOT NULL,
    status character varying(32) DEFAULT 'PENDING'::character varying NOT NULL,
    input_payload jsonb,
    session_ref character varying(256),
    last_seq bigint DEFAULT 0,
    lease_token character varying(64),
    lease_until timestamp without time zone,
    attempts integer DEFAULT 0 NOT NULL,
    deadline_at timestamp without time zone,
    started_at timestamp without time zone,
    finished_at timestamp without time zone,
    error_code character varying(64),
    error_message character varying(1000),
    reply_outbound_id bigint,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    business_type character varying(32),
    business_id bigint,
    device_id bigint,
    session_id bigint
);


--
-- Name: agent_device_task_delivery; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_device_task_delivery (
    id bigint NOT NULL,
    task_id bigint NOT NULL,
    delivery_id bigint NOT NULL,
    delete_flag boolean DEFAULT false NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: agent_device_tool; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_device_tool (
    id bigint NOT NULL,
    tenant_id bigint,
    connection_id bigint NOT NULL,
    name character varying(64) NOT NULL,
    display_name character varying(128),
    description text,
    version character varying(32) NOT NULL,
    risk character varying(16) DEFAULT 'WRITE'::character varying NOT NULL,
    enabled boolean DEFAULT true NOT NULL,
    async boolean DEFAULT false NOT NULL,
    platforms jsonb,
    input_schema jsonb,
    output_schema jsonb,
    requirements jsonb,
    max_timeout_sec integer,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(500),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone,
    device_id bigint
);


--
-- Name: agent_device_tool_run; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_device_tool_run (
    id bigint NOT NULL,
    tenant_id bigint,
    connection_id bigint NOT NULL,
    tool_id bigint NOT NULL,
    session_id bigint,
    run_id bigint,
    call_id character varying(128),
    status character varying(32) DEFAULT 'QUEUED'::character varying NOT NULL,
    arguments jsonb,
    result jsonb,
    summary text,
    remark character varying(500),
    error_code character varying(64),
    error_message character varying(1000),
    job_id character varying(128),
    progress integer DEFAULT 0 NOT NULL,
    lease_token character varying(64),
    started_at timestamp without time zone,
    finished_at timestamp without time zone,
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone,
    device_id bigint
);


--
-- Name: agent_document; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_document (
    id bigint NOT NULL,
    title character varying(500) DEFAULT ''::character varying NOT NULL,
    content text DEFAULT ''::text NOT NULL,
    content_type character varying(20) DEFAULT 'markdown'::character varying NOT NULL,
    session_id bigint NOT NULL,
    instance_id bigint NOT NULL,
    run_id bigint,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    share_token character varying(64),
    version integer DEFAULT 1 NOT NULL,
    folder_id bigint,
    owner_scope character varying(16) DEFAULT 'USER'::character varying NOT NULL
);


--
-- Name: agent_document_comment; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_document_comment (
    id bigint NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    document_id bigint NOT NULL,
    parent_id bigint,
    author_user_id bigint,
    author_name character varying(100),
    content text NOT NULL,
    quoted_text character varying(500),
    status character varying(20) DEFAULT 'OPEN'::character varying NOT NULL,
    resolved_by bigint,
    resolved_at timestamp without time zone,
    remark character varying(500),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: agent_document_comment_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_document_comment_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_document_comment_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_document_comment_id_seq OWNED BY public.agent_document_comment.id;


--
-- Name: agent_document_folder; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_document_folder (
    id bigint NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    owner_user_id bigint NOT NULL,
    parent_id bigint,
    name character varying(128) NOT NULL,
    instance_id bigint,
    system_key character varying(32),
    sort_order integer DEFAULT 0 NOT NULL,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(500),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: agent_document_folder_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_document_folder_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_document_folder_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_document_folder_id_seq OWNED BY public.agent_document_folder.id;


--
-- Name: agent_document_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_document_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_document_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_document_id_seq OWNED BY public.agent_document.id;


--
-- Name: agent_entity_binding; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_entity_binding (
    id bigint NOT NULL,
    tenant_id bigint,
    entity_type character varying(32) NOT NULL,
    entity_id bigint NOT NULL,
    super_agent_id bigint NOT NULL,
    binding_role character varying(16) DEFAULT 'ASSISTANT'::character varying NOT NULL,
    capability_scope jsonb,
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: agent_entity_binding_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_entity_binding_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_entity_binding_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_entity_binding_id_seq OWNED BY public.agent_entity_binding.id;


--
-- Name: agent_event; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_event (
    id bigint NOT NULL,
    tenant_id bigint,
    thread_id bigint,
    seq bigint,
    kind character varying(48) NOT NULL,
    external_id character varying(256),
    dedupe_key character varying(256) NOT NULL,
    payload jsonb,
    status character varying(32) DEFAULT 'RECEIVED'::character varying NOT NULL,
    group_decision character varying(32),
    group_reason character varying(512),
    group_processed_at timestamp without time zone,
    received_at timestamp without time zone DEFAULT now() NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    next_retry_at timestamp without time zone,
    actor_type character varying(16),
    actor_id bigint
);


--
-- Name: agent_event_delivery; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_event_delivery (
    id bigint NOT NULL,
    tenant_id bigint,
    event_id bigint NOT NULL,
    super_agent_id bigint NOT NULL,
    target_session_id bigint,
    decision character varying(32) NOT NULL,
    reason character varying(512),
    delivered_at timestamp without time zone,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    status character varying(32) DEFAULT 'PENDING'::character varying NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    next_retry_at timestamp without time zone,
    claimed_at timestamp without time zone,
    actor_type character varying(16),
    actor_id bigint,
    router_run_id bigint,
    target_task_id bigint
);


--
-- Name: agent_event_delivery_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_event_delivery_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_event_delivery_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_event_delivery_id_seq OWNED BY public.agent_event_delivery.id;


--
-- Name: agent_event_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_event_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_event_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_event_id_seq OWNED BY public.agent_event.id;


--
-- Name: agent_file_store; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_file_store (
    id bigint NOT NULL,
    biz_key character varying(64) NOT NULL,
    file_key character varying(128) NOT NULL,
    file_name character varying(255) NOT NULL,
    content bytea NOT NULL,
    size_bytes bigint DEFAULT 0 NOT NULL,
    content_type character varying(128) DEFAULT 'application/octet-stream'::character varying NOT NULL,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(500),
    delete_flag smallint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: agent_file_store_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_file_store_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_file_store_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_file_store_id_seq OWNED BY public.agent_file_store.id;


--
-- Name: agent_identity_provider; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_identity_provider (
    id bigint NOT NULL,
    code character varying(64) NOT NULL,
    type character varying(16) DEFAULT 'OIDC'::character varying NOT NULL,
    name character varying(128) NOT NULL,
    issuer character varying(512) NOT NULL,
    client_id character varying(256) NOT NULL,
    client_secret character varying(1024) NOT NULL,
    authorization_endpoint character varying(512) NOT NULL,
    token_endpoint character varying(512) NOT NULL,
    jwks_url character varying(512) NOT NULL,
    scopes character varying(512),
    claim_mappings jsonb,
    default_role_id bigint,
    enabled boolean DEFAULT true NOT NULL,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(500),
    delete_flag smallint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    tenant_id bigint,
    scope_kind character varying(20) DEFAULT 'PLATFORM'::character varying NOT NULL,
    default_org_id bigint,
    CONSTRAINT ck_identity_provider_scope_kind CHECK (scope_kind IN ('PLATFORM', 'ENTERPRISE')),
    CONSTRAINT ck_identity_provider_scope_tenant CHECK (((((scope_kind)::text = 'PLATFORM'::text) AND (tenant_id IS NULL)) OR (((scope_kind)::text = 'ENTERPRISE'::text) AND (tenant_id IS NOT NULL))))
);


--
-- Name: agent_identity_provider_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_identity_provider_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_identity_provider_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_identity_provider_id_seq OWNED BY public.agent_identity_provider.id;


--
-- Name: agent_input_message; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_input_message (
    id bigint NOT NULL,
    message_id character varying(64) NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    session_id bigint NOT NULL,
    anchor_run_id bigint,
    consumed_run_id bigint,
    source character varying(16) DEFAULT 'USER'::character varying NOT NULL,
    mode character varying(16) NOT NULL,
    status character varying(16) DEFAULT 'PENDING'::character varying NOT NULL,
    enqueued_seq bigint NOT NULL,
    content text NOT NULL,
    attachments text,
    model_route_id bigint,
    reasoning_effort character varying(16),
    run_mode character varying(16),
    device_connection_id bigint,
    no_clarification boolean,
    timeline_seq bigint,
    consumed_boundary bigint,
    claim_expires_at timestamp without time zone,
    attempts integer DEFAULT 0 NOT NULL,
    error_message character varying(500),
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64) DEFAULT ''::character varying NOT NULL,
    updated_by character varying(64) DEFAULT ''::character varying NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: agent_input_message_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_input_message_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_input_message_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_input_message_id_seq OWNED BY public.agent_input_message.id;


--
-- Name: agent_instance; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_instance (
    id bigint NOT NULL,
    name character varying(200) DEFAULT ''::character varying NOT NULL,
    description text,
    system_prompt text,
    image text,
    model_route_id bigint,
    custom_instructions jsonb,
    status character varying(20) DEFAULT 'ENABLED'::character varying NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    business_type character varying(64),
    max_loop_count integer,
    config jsonb,
    allow_console_session boolean DEFAULT true NOT NULL,
    allow_widget_session boolean DEFAULT false NOT NULL,
    completion_protocol character varying(30),
    instance_role character varying(32) DEFAULT 'CHAT'::character varying NOT NULL,
    owner_scope character varying(16) DEFAULT 'USER'::character varying NOT NULL,
    active_input_mode character varying(16)
);


--
-- Name: agent_instance_capability; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_instance_capability (
    id bigint NOT NULL,
    instance_id bigint NOT NULL,
    capability_type character varying(20) DEFAULT ''::character varying NOT NULL,
    capability_id bigint DEFAULT 0 NOT NULL,
    status character varying(20) DEFAULT 'ENABLED'::character varying NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    capability_key character varying(64) DEFAULT ''::character varying NOT NULL
);


--
-- Name: agent_instance_capability_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_instance_capability_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_instance_capability_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_instance_capability_id_seq OWNED BY public.agent_instance_capability.id;


--
-- Name: agent_instance_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_instance_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_instance_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_instance_id_seq OWNED BY public.agent_instance.id;


--
-- Name: agent_llm_interaction_record; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_llm_interaction_record (
    id bigint NOT NULL,
    run_id bigint,
    session_id bigint,
    interaction_type character varying(50) NOT NULL,
    model_name character varying(200),
    request_body text,
    response_body text,
    http_status integer,
    duration_ms integer,
    error_message text,
    success boolean DEFAULT true NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone,
    delete_flag smallint DEFAULT 0,
    tenant_id bigint,
    reasoning text,
    reply_content text,
    sub_agent_run_id bigint,
    usage jsonb,
    prompt_tokens integer,
    completion_tokens integer,
    total_tokens integer,
    cache_hit_tokens integer,
    cache_miss_tokens integer,
    turn_no integer,
    status character varying(16) DEFAULT 'COMPLETED'::character varying NOT NULL,
    attempt_no integer DEFAULT 0 NOT NULL,
    retry_no integer DEFAULT 0 NOT NULL,
    retry_attempt integer,
    finish_reason character varying(32),
    super_agent_id bigint,
    session_type character varying(32),
    thread_id bigint,
    stream_attempts integer,
    stream_retry_count integer,
    stream_error character varying(512)
);


--
-- Name: agent_llm_interaction_record_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_llm_interaction_record_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_llm_interaction_record_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_llm_interaction_record_id_seq OWNED BY public.agent_llm_interaction_record.id;


--
-- Name: agent_local_runtime_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_local_runtime_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_local_runtime_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_local_runtime_id_seq OWNED BY public.agent_device_connection.id;


--
-- Name: agent_local_session_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_local_session_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_local_session_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_local_session_id_seq OWNED BY public.agent_device_session.id;


--
-- Name: agent_local_task_delivery_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_local_task_delivery_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_local_task_delivery_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_local_task_delivery_id_seq OWNED BY public.agent_device_task_delivery.id;


--
-- Name: agent_local_task_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_local_task_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_local_task_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_local_task_id_seq OWNED BY public.agent_device_task.id;


--
-- Name: agent_local_tool_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_local_tool_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_local_tool_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_local_tool_id_seq OWNED BY public.agent_device_tool.id;


--
-- Name: agent_local_tool_run_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_local_tool_run_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_local_tool_run_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_local_tool_run_id_seq OWNED BY public.agent_device_tool_run.id;


--
-- Name: agent_memory; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_memory (
    id bigint NOT NULL,
    type character varying(20) DEFAULT ''::character varying NOT NULL,
    session_id bigint,
    run_id bigint,
    task_id bigint,
    summary text,
    content jsonb,
    status character varying(20) DEFAULT 'ENABLED'::character varying NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: agent_memory_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_memory_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_memory_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_memory_id_seq OWNED BY public.agent_memory.id;


--
-- Name: agent_message_feedback; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_message_feedback (
    id bigint NOT NULL,
    session_id bigint NOT NULL,
    run_id bigint NOT NULL,
    interaction_id bigint NOT NULL,
    user_id bigint NOT NULL,
    value character varying(16) NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL
);


--
-- Name: agent_message_feedback_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_message_feedback_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_message_feedback_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_message_feedback_id_seq OWNED BY public.agent_message_feedback.id;


--
-- Name: agent_model_provider; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_model_provider (
    id bigint NOT NULL,
    name character varying(128) DEFAULT ''::character varying NOT NULL,
    base_url character varying(500),
    api_key_id bigint,
    config jsonb,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    owner_scope character varying(16) DEFAULT 'USER'::character varying NOT NULL
);


--
-- Name: agent_model_provider_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_model_provider_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_model_provider_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_model_provider_id_seq OWNED BY public.agent_model_provider.id;


--
-- Name: agent_model_route; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_model_route (
    id bigint NOT NULL,
    provider_id bigint NOT NULL,
    model_name character varying(255) DEFAULT ''::character varying NOT NULL,
    company character varying(50) DEFAULT 'deepseek'::character varying,
    weight integer DEFAULT 100 NOT NULL,
    max_input_tokens bigint DEFAULT 128000,
    max_output_tokens bigint DEFAULT 16000,
    fallback_ids jsonb,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    supports_attachment boolean DEFAULT false NOT NULL,
    completion_protocol character varying(30) DEFAULT 'STRICT_FINISH'::character varying NOT NULL,
    reasoning_supported boolean,
    reasoning_mode character varying(20),
    reasoning_levels jsonb,
    reasoning_answer_reserve_ratio numeric,
    is_default boolean DEFAULT false NOT NULL,
    owner_scope character varying(16) DEFAULT 'USER'::character varying NOT NULL
);


--
-- Name: agent_model_route_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_model_route_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_model_route_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_model_route_id_seq OWNED BY public.agent_model_route.id;


--
-- Name: agent_outbound_message; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_outbound_message (
    id bigint NOT NULL,
    tenant_id bigint,
    super_agent_id bigint NOT NULL,
    thread_id bigint,
    idempotency_key character varying(128) NOT NULL,
    payload jsonb,
    status character varying(32) DEFAULT 'PENDING'::character varying NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    next_retry_at timestamp without time zone,
    external_message_id character varying(256),
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    actor_type character varying(16),
    actor_id bigint,
    lease_token character varying(64),
    lease_until timestamp without time zone
);


--
-- Name: agent_outbound_message_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_outbound_message_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_outbound_message_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_outbound_message_id_seq OWNED BY public.agent_outbound_message.id;


--
-- Name: agent_pending_clarification; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_pending_clarification (
    id bigint NOT NULL,
    session_id bigint NOT NULL,
    run_id bigint NOT NULL,
    title character varying(255) NOT NULL,
    type character varying(32) NOT NULL,
    options text,
    user_response text,
    created_at timestamp without time zone DEFAULT now(),
    message_id bigint,
    created_by character varying(64) DEFAULT ''::character varying NOT NULL,
    updated_by character varying(64) DEFAULT ''::character varying NOT NULL,
    updated_at timestamp without time zone,
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    clarification_id character varying(16),
    multiple boolean DEFAULT false NOT NULL,
    description text,
    target_user_id bigint,
    expires_at timestamp without time zone,
    answered_by bigint
);


--
-- Name: agent_pending_clarification_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_pending_clarification_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_pending_clarification_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_pending_clarification_id_seq OWNED BY public.agent_pending_clarification.id;


--
-- Name: agent_pending_wait; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_pending_wait (
    id bigint NOT NULL,
    session_id bigint NOT NULL,
    run_id bigint NOT NULL,
    call_id character varying(128) DEFAULT ''::character varying,
    wait_ms integer DEFAULT 0 NOT NULL,
    wake_at timestamp without time zone NOT NULL,
    status character varying(20) DEFAULT 'PENDING'::character varying NOT NULL,
    reason character varying(500) DEFAULT ''::character varying,
    resumed_at timestamp without time zone,
    created_by character varying(64) DEFAULT ''::character varying NOT NULL,
    updated_by character varying(64) DEFAULT ''::character varying NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone,
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    last_error character varying(500),
    kind character varying(16) DEFAULT 'WAIT'::character varying NOT NULL,
    error_status integer,
    suspension_id bigint,
    outcome character varying(32),
    result_json text,
    ready_at timestamp without time zone
);


--
-- Name: agent_pending_wait_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_pending_wait_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_pending_wait_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_pending_wait_id_seq OWNED BY public.agent_pending_wait.id;


--
-- Name: agent_router_fork; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_router_fork (
    id bigint NOT NULL,
    parent_session_id bigint NOT NULL,
    child_session_id bigint NOT NULL,
    child_run_id bigint,
    thread_id bigint NOT NULL,
    super_agent_id bigint NOT NULL,
    seq_from bigint NOT NULL,
    seq_to bigint NOT NULL,
    state character varying(32) NOT NULL,
    status character varying(32) DEFAULT 'ACTIVE'::character varying,
    remark character varying(500),
    result_summary text,
    reply_text text,
    merge_error character varying(500),
    created_at timestamp without time zone NOT NULL,
    merged_at timestamp without time zone,
    tenant_id bigint,
    created_by character varying(64),
    updated_by character varying(64),
    updated_at timestamp without time zone,
    delete_flag boolean DEFAULT false
);


--
-- Name: agent_router_fork_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_router_fork_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_router_fork_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_router_fork_id_seq OWNED BY public.agent_router_fork.id;


--
-- Name: agent_run; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_run (
    id bigint NOT NULL,
    session_id bigint NOT NULL,
    type character varying(10) DEFAULT ''::character varying NOT NULL,
    user_message text DEFAULT ''::text NOT NULL,
    assistant_reply text,
    intent_classification text,
    task_id bigint,
    status character varying(20) DEFAULT 'PENDING'::character varying NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    reasoning text,
    loop_capped boolean DEFAULT false NOT NULL,
    attachments text,
    loop_count integer DEFAULT 0 NOT NULL,
    error_message text,
    loop_limit integer,
    run_mode character varying(16) DEFAULT 'WRITE'::character varying NOT NULL,
    completion_protocol character varying(30),
    wait_kind character varying(16),
    retry_attempt integer DEFAULT 0 NOT NULL,
    model_route_id bigint,
    reasoning_effort character varying(20),
    reasoning_budget_tokens integer,
    trigger_event_id bigint,
    batch_id bigint,
    thread_id bigint,
    finish_status character varying(32),
    no_clarification boolean DEFAULT false NOT NULL,
    execution_phase character varying(24),
    active_suspension_id bigint,
    execution_fence bigint DEFAULT 0 NOT NULL,
    execution_owner character varying(128),
    execution_lease_until timestamp without time zone,
    prompt_source character varying(24) DEFAULT 'USER'::character varying NOT NULL
);


--
-- Name: agent_run_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_run_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_run_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_run_id_seq OWNED BY public.agent_run.id;


--
-- Name: agent_run_suspension; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_run_suspension (
    id bigint NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    session_id bigint NOT NULL,
    run_id bigint NOT NULL,
    generation bigint DEFAULT 0 NOT NULL,
    loop_no integer DEFAULT 0 NOT NULL,
    kind character varying(24) NOT NULL,
    resume_action character varying(32) NOT NULL,
    state character varying(24) NOT NULL,
    trigger_wait_id bigint,
    resume_payload text,
    resume_result_ref text,
    lease_owner character varying(128),
    lease_until timestamp without time zone,
    attempts integer DEFAULT 0 NOT NULL,
    last_error character varying(500),
    close_reason character varying(255),
    version bigint DEFAULT 0 NOT NULL,
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64) DEFAULT ''::character varying NOT NULL,
    updated_by character varying(64) DEFAULT ''::character varying NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    join_policy character varying(8) DEFAULT 'ANY'::character varying NOT NULL
);


--
-- Name: agent_run_suspension_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_run_suspension_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_run_suspension_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_run_suspension_id_seq OWNED BY public.agent_run_suspension.id;


--
-- Name: agent_session; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_session (
    id bigint NOT NULL,
    title character varying(200) DEFAULT ''::character varying,
    agent_instance_id bigint NOT NULL,
    context_data jsonb,
    cached_in_redis boolean DEFAULT false NOT NULL,
    summary text,
    summary_updated_at timestamp without time zone,
    summary_model_route_id bigint,
    title_auto_generated boolean DEFAULT true NOT NULL,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    run_mode character varying(16) DEFAULT 'WRITE'::character varying NOT NULL,
    session_type character varying(32) DEFAULT 'CONSOLE'::character varying NOT NULL,
    super_agent_id bigint,
    thread_id bigint,
    work_item_id bigint,
    parent_session_id bigint,
    fork_kind character varying(32),
    fork_state character varying(32),
    next_merge_seq bigint DEFAULT 0,
    device_connection_id bigint,
    active_input_mode character varying(16)
);


--
-- Name: agent_session_cleanup_run; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_session_cleanup_run (
    id bigint NOT NULL,
    trigger_type character varying(20) NOT NULL,
    dry_run boolean DEFAULT true NOT NULL,
    status character varying(20) DEFAULT 'RUNNING'::character varying NOT NULL,
    retention_days integer,
    file_retention_days integer,
    cutoff timestamp without time zone,
    file_cutoff timestamp without time zone,
    session_count integer DEFAULT 0 NOT NULL,
    total_rows bigint DEFAULT 0 NOT NULL,
    skipped_active_sessions bigint DEFAULT 0 NOT NULL,
    batches integer DEFAULT 0 NOT NULL,
    truncated boolean DEFAULT false NOT NULL,
    elapsed_ms bigint,
    table_stats jsonb,
    skip_reason character varying(255),
    error_message text,
    started_at timestamp without time zone DEFAULT now() NOT NULL,
    finished_at timestamp without time zone,
    remark character varying(500),
    delete_flag smallint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    total_sessions integer
);


--
-- Name: agent_session_cleanup_run_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_session_cleanup_run_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_session_cleanup_run_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_session_cleanup_run_id_seq OWNED BY public.agent_session_cleanup_run.id;


--
-- Name: agent_session_context; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_session_context (
    session_id bigint NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    summary text,
    tail_json text,
    anchor_index integer DEFAULT 0 NOT NULL,
    anchor_run_id bigint,
    version bigint DEFAULT 0 NOT NULL,
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64) DEFAULT ''::character varying NOT NULL,
    updated_by character varying(64) DEFAULT ''::character varying NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: agent_session_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_session_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_session_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_session_id_seq OWNED BY public.agent_session.id;


--
-- Name: agent_session_input; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_session_input (
    id bigint NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    super_agent_id bigint NOT NULL,
    thread_id bigint NOT NULL,
    session_id bigint NOT NULL,
    run_id bigint NOT NULL,
    input_type character varying(16) NOT NULL,
    input_id character varying(64) NOT NULL,
    title character varying(500),
    description text,
    options text,
    multiple boolean DEFAULT false NOT NULL,
    tool_calls text,
    status character varying(16) DEFAULT 'PENDING'::character varying NOT NULL,
    card_outbound_id bigint,
    responded_by character varying(64),
    responded_at timestamp without time zone,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64) DEFAULT ''::character varying NOT NULL,
    updated_by character varying(64) DEFAULT ''::character varying NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    requested_by bigint,
    decisions text,
    answer text
);


--
-- Name: agent_session_input_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_session_input_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_session_input_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_session_input_id_seq OWNED BY public.agent_session_input.id;


--
-- Name: agent_session_notification; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_session_notification (
    id bigint NOT NULL,
    notification_id character varying(64) NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    session_id bigint NOT NULL,
    source_type character varying(32) NOT NULL,
    source_id character varying(64) NOT NULL,
    payload_json text NOT NULL,
    status character varying(16) DEFAULT 'PENDING'::character varying NOT NULL,
    delivered_at timestamp without time zone,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64) DEFAULT ''::character varying NOT NULL,
    updated_by character varying(64) DEFAULT ''::character varying NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: agent_session_notification_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_session_notification_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_session_notification_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_session_notification_id_seq OWNED BY public.agent_session_notification.id;


--
-- Name: agent_session_todo; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_session_todo (
    id bigint NOT NULL,
    session_id bigint NOT NULL,
    run_id bigint,
    content character varying(500) NOT NULL,
    status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    priority character varying(10) DEFAULT 'medium'::character varying NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    skill_id bigint,
    step_id character varying(64)
);


--
-- Name: agent_session_todo_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_session_todo_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_session_todo_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_session_todo_id_seq OWNED BY public.agent_session_todo.id;


--
-- Name: agent_sso_identity; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_sso_identity (
    id bigint NOT NULL,
    provider_code character varying(64) NOT NULL,
    subject character varying(512) NOT NULL,
    agent_user_id bigint NOT NULL,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(500),
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    display_subject character varying(512)
);


--
-- Name: agent_sso_identity_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_sso_identity_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_sso_identity_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_sso_identity_id_seq OWNED BY public.agent_sso_identity.id;


--
-- Name: agent_sub_agent_report; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_sub_agent_report (
    id bigint NOT NULL,
    report_id character varying(64) NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    parent_session_id bigint NOT NULL,
    parent_run_id bigint,
    parent_sub_agent_run_id bigint,
    sub_agent_run_id bigint,
    group_id character varying(64),
    kind character varying(24) DEFAULT 'subagent'::character varying NOT NULL,
    status character varying(24) NOT NULL,
    payload_json text NOT NULL,
    delivery_status character varying(16) DEFAULT 'PENDING'::character varying NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    last_error text,
    delivered_at timestamp without time zone,
    remark character varying(512),
    delete_flag smallint DEFAULT 0 NOT NULL,
    created_by character varying(64) DEFAULT ''::character varying NOT NULL,
    updated_by character varying(64) DEFAULT ''::character varying NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: agent_sub_agent_report_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_sub_agent_report_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_sub_agent_report_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_sub_agent_report_id_seq OWNED BY public.agent_sub_agent_report.id;


--
-- Name: agent_sub_agent_run; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_sub_agent_run (
    id bigint NOT NULL,
    session_id bigint NOT NULL,
    run_id bigint,
    parent_run_id bigint,
    parent_tool_call_id character varying(100),
    agent_type character varying(30) DEFAULT 'SKILL'::character varying NOT NULL,
    agent_ref character varying(100) DEFAULT ''::character varying NOT NULL,
    display_name character varying(200) DEFAULT ''::character varying NOT NULL,
    status character varying(20) DEFAULT 'RUNNING'::character varying NOT NULL,
    started_at timestamp without time zone DEFAULT now() NOT NULL,
    finished_at timestamp without time zone,
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    group_id character varying(64),
    task_key character varying(100),
    result_text text,
    error_category character varying(64),
    error_message text,
    duration_ms bigint,
    truncated boolean DEFAULT false NOT NULL
);


--
-- Name: agent_sub_agent_run_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_sub_agent_run_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_sub_agent_run_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_sub_agent_run_id_seq OWNED BY public.agent_sub_agent_run.id;


--
-- Name: agent_sub_agent_run_message; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_sub_agent_run_message (
    id bigint NOT NULL,
    sub_agent_run_id bigint NOT NULL,
    seq integer NOT NULL,
    role character varying(20) NOT NULL,
    content text,
    tool_calls_payload text,
    tool_call_id character varying(128),
    reasoning_content text,
    status character varying(24) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(512),
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(64) DEFAULT ''::character varying NOT NULL,
    updated_by character varying(64) DEFAULT ''::character varying NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: agent_sub_agent_run_message_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_sub_agent_run_message_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_sub_agent_run_message_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_sub_agent_run_message_id_seq OWNED BY public.agent_sub_agent_run_message.id;


--
-- Name: agent_super_agent; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_super_agent (
    id bigint NOT NULL,
    tenant_id bigint,
    owner_user_id bigint,
    agent_key character varying(64) NOT NULL,
    name character varying(128) NOT NULL,
    description character varying(512),
    router_instance_id bigint,
    worker_instance_id bigint,
    config jsonb,
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    position_code character varying(64),
    position_name_cn character varying(128),
    position_name_en character varying(128),
    public_visible boolean DEFAULT false NOT NULL,
    agent_type character varying(16) DEFAULT 'CLOUD'::character varying NOT NULL,
    device_connection_id bigint
);


--
-- Name: COLUMN agent_super_agent.public_visible; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.agent_super_agent.public_visible IS 'Visible to same-tenant users when creating a group chat';


--
-- Name: agent_super_agent_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_super_agent_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_super_agent_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_super_agent_id_seq OWNED BY public.agent_super_agent.id;


--
-- Name: agent_system_config; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_system_config (
    id bigint NOT NULL,
    config_group character varying(64) NOT NULL,
    config_key character varying(128) NOT NULL,
    config_value text,
    is_secret boolean DEFAULT false NOT NULL,
    description character varying(255),
    delete_flag smallint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: agent_system_config_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_system_config_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_system_config_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_system_config_id_seq OWNED BY public.agent_system_config.id;


--
-- Name: agent_task; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_task (
    id bigint NOT NULL,
    goal text,
    context_json jsonb,
    expected_output_json jsonb,
    config jsonb,
    instance_id bigint,
    session_id bigint,
    run_id bigint,
    status character varying(30) DEFAULT 'QUEUED'::character varying NOT NULL,
    result_json jsonb,
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    remark character varying(500),
    callback_url character varying(500),
    poll_phase character varying(20),
    polled_at timestamp without time zone,
    started_at timestamp without time zone,
    task_timeout_seconds integer
);


--
-- Name: COLUMN agent_task.task_timeout_seconds; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.agent_task.task_timeout_seconds IS '任务超时秒数；NULL 表示使用 AS 侧配置默认值';


--
-- Name: agent_task_artifact; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_task_artifact (
    id bigint NOT NULL,
    task_id bigint NOT NULL,
    artifact_type character varying(50) DEFAULT 'task_contract'::character varying NOT NULL,
    content text,
    schema_ref text,
    run_id bigint,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(500),
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    tenant_id bigint
);


--
-- Name: agent_task_artifact_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_task_artifact_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_task_artifact_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_task_artifact_id_seq OWNED BY public.agent_task_artifact.id;


--
-- Name: agent_task_automation; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_task_automation (
    id bigint NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    session_id bigint NOT NULL,
    instance_id bigint NOT NULL,
    name character varying(120) NOT NULL,
    prompt text NOT NULL,
    cron character varying(120) NOT NULL,
    timezone character varying(64) DEFAULT 'Asia/Shanghai'::character varying NOT NULL,
    status character varying(16) DEFAULT 'ACTIVE'::character varying NOT NULL,
    misfire_policy character varying(16) DEFAULT 'SKIP'::character varying NOT NULL,
    block_policy character varying(16) DEFAULT 'SKIP'::character varying NOT NULL,
    max_runs integer,
    fire_count integer DEFAULT 0 NOT NULL,
    end_at timestamp without time zone,
    next_fire_at timestamp without time zone,
    last_fire_at timestamp without time zone,
    last_run_id bigint,
    last_error character varying(500),
    consecutive_failures integer DEFAULT 0 NOT NULL,
    remark character varying(500),
    delete_flag smallint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: agent_task_automation_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_task_automation_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_task_automation_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_task_automation_id_seq OWNED BY public.agent_task_automation.id;


--
-- Name: agent_task_automation_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_task_automation_log (
    id bigint NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    automation_id bigint NOT NULL,
    session_id bigint NOT NULL,
    scheduled_fire_at timestamp without time zone NOT NULL,
    actual_fire_at timestamp without time zone,
    status character varying(16) NOT NULL,
    run_id bigint,
    error_message character varying(500),
    duration_ms integer,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    input_json text,
    result_text text
);


--
-- Name: agent_task_automation_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_task_automation_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_task_automation_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_task_automation_log_id_seq OWNED BY public.agent_task_automation_log.id;


--
-- Name: agent_task_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_task_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_task_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_task_id_seq OWNED BY public.agent_task.id;


--
-- Name: agent_thread; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_thread (
    id bigint NOT NULL,
    tenant_id bigint,
    channel_binding_id bigint,
    external_thread_id character varying(256),
    kind character varying(32),
    title character varying(512),
    group_router_session_id bigint,
    summary text,
    event_seq bigint DEFAULT 0 NOT NULL,
    state character varying(32) DEFAULT 'OPEN'::character varying NOT NULL,
    meta jsonb,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    actor_type character varying(16),
    actor_id bigint,
    router_session_id bigint
);


--
-- Name: agent_thread_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_thread_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_thread_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_thread_id_seq OWNED BY public.agent_thread.id;


--
-- Name: agent_thread_subscription; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_thread_subscription (
    id bigint NOT NULL,
    tenant_id bigint,
    thread_id bigint NOT NULL,
    super_agent_id bigint NOT NULL,
    mode character varying(16) DEFAULT 'PASS_THROUGH'::character varying NOT NULL,
    status character varying(16) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: agent_thread_subscription_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_thread_subscription_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_thread_subscription_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_thread_subscription_id_seq OWNED BY public.agent_thread_subscription.id;


--
-- Name: agent_timeline; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_timeline (
    id bigint NOT NULL,
    session_id bigint NOT NULL,
    run_id bigint,
    seq bigint NOT NULL,
    kind character varying(30) NOT NULL,
    subtype character varying(40),
    state character varying(20) DEFAULT 'RUNNING'::character varying NOT NULL,
    group_id bigint,
    title character varying(300),
    ref_run_id bigint,
    ref_interaction_id bigint,
    ref_tool_call_id bigint,
    ref_sub_agent_run_id bigint,
    ref_clarification_id bigint,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(500),
    delete_flag smallint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    ref_compact_id bigint,
    ref_approval_id bigint,
    tenant_id bigint,
    ref_job_id character varying(64),
    ref_input_message_id bigint
);


--
-- Name: agent_timeline_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_timeline_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_timeline_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_timeline_id_seq OWNED BY public.agent_timeline.id;


--
-- Name: agent_tool_approval; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_tool_approval (
    id bigint NOT NULL,
    approval_id character varying(64) NOT NULL,
    session_id bigint NOT NULL,
    run_id bigint NOT NULL,
    tool_calls text NOT NULL,
    status character varying(16) DEFAULT 'PENDING'::character varying NOT NULL,
    approved_by character varying(100),
    comment text,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    source character varying(16) DEFAULT 'CLOUD'::character varying NOT NULL,
    executor character varying(16) DEFAULT 'BACKEND'::character varying NOT NULL,
    connection_id bigint,
    scope character varying(16),
    expires_at timestamp without time zone,
    decided_at timestamp without time zone,
    decisions text
);


--
-- Name: agent_tool_approval_grant; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_tool_approval_grant (
    id bigint NOT NULL,
    session_id bigint NOT NULL,
    run_id bigint,
    tool_ref character varying(300) NOT NULL,
    scope character varying(8) NOT NULL,
    approved_by character varying(100),
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    status character varying(16) DEFAULT 'APPROVED'::character varying NOT NULL,
    display_name character varying(200),
    security_level character varying(8) DEFAULT 'L2'::character varying NOT NULL
);


--
-- Name: agent_tool_approval_grant_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_tool_approval_grant_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_tool_approval_grant_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_tool_approval_grant_id_seq OWNED BY public.agent_tool_approval_grant.id;


--
-- Name: agent_tool_approval_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_tool_approval_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_tool_approval_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_tool_approval_id_seq OWNED BY public.agent_tool_approval.id;


--
-- Name: agent_tool_call_record; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_tool_call_record (
    id bigint NOT NULL,
    step_id bigint NOT NULL,
    run_id bigint,
    session_id bigint NOT NULL,
    tool_name character varying(200) NOT NULL,
    display_name_cn character varying(200),
    arguments_json text,
    artifact text,
    status character varying(30) DEFAULT 'PENDING'::character varying NOT NULL,
    error_message text,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    call_id character varying(255) DEFAULT NULL::character varying,
    compressed_arguments text,
    compressed_artifact text,
    display_name_en character varying(255) DEFAULT NULL::character varying,
    sub_agent_run_id bigint,
    turn_no integer,
    device_id character varying(64),
    device_name character varying(128),
    exec_source character varying(16),
    background_task boolean DEFAULT false NOT NULL
);


--
-- Name: agent_tool_call_record_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_tool_call_record_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_tool_call_record_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_tool_call_record_id_seq OWNED BY public.agent_tool_call_record.id;


--
-- Name: agent_user; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_user (
    id bigint NOT NULL,
    username character varying(100) NOT NULL,
    password character varying(255) NOT NULL,
    display_name character varying(200) DEFAULT ''::character varying NOT NULL,
    email character varying(200),
    avatar text,
    english_name character varying(64),
    super_admin character varying(10) DEFAULT 'NO'::character varying NOT NULL,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    last_login_at timestamp without time zone,
    last_login_ip character varying(45),
    last_login_ua character varying(500)
);


--
-- Name: agent_user_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_user_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_user_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_user_id_seq OWNED BY public.agent_user.id;


--
-- Name: agent_user_in_loop_record; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_user_in_loop_record (
    id bigint NOT NULL,
    step_id bigint NOT NULL,
    run_id bigint,
    session_id bigint NOT NULL,
    interaction_type character varying(30) NOT NULL,
    status character varying(30) DEFAULT 'WAITING'::character varying NOT NULL,
    prompt text,
    response text,
    responded_by character varying(100),
    result character varying(30),
    comment text,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL
);


--
-- Name: agent_user_in_loop_record_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_user_in_loop_record_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_user_in_loop_record_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_user_in_loop_record_id_seq OWNED BY public.agent_user_in_loop_record.id;


--
-- Name: agent_user_preference; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_user_preference (
    id bigint NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    user_id bigint NOT NULL,
    active_input_mode character varying(16),
    status character varying(16) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64) DEFAULT ''::character varying NOT NULL,
    updated_by character varying(64) DEFAULT ''::character varying NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: agent_user_preference_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_user_preference_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_user_preference_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_user_preference_id_seq OWNED BY public.agent_user_preference.id;


--
-- Name: agent_user_token; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_user_token (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    token_hash character varying(64) NOT NULL,
    token_prefix character varying(12) NOT NULL,
    source character varying(16) NOT NULL,
    user_agent character varying(500),
    login_ip character varying(64),
    expires_at timestamp without time zone NOT NULL,
    last_used_at timestamp without time zone,
    revoked_at timestamp without time zone,
    status character varying(16) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(500),
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: agent_user_token_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_user_token_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_user_token_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_user_token_id_seq OWNED BY public.agent_user_token.id;


--
-- Name: agent_watchdog_run; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_watchdog_run (
    id bigint NOT NULL,
    tenant_id bigint,
    status character varying(32) DEFAULT 'RUNNING'::character varying NOT NULL,
    dispatched_stuck integer DEFAULT 0 NOT NULL,
    delivery_stuck integer DEFAULT 0 NOT NULL,
    outbound_stuck integer DEFAULT 0 NOT NULL,
    error_message character varying(1024),
    started_at timestamp without time zone DEFAULT now() NOT NULL,
    finished_at timestamp without time zone,
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: agent_watchdog_run_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_watchdog_run_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_watchdog_run_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_watchdog_run_id_seq OWNED BY public.agent_watchdog_run.id;


--
-- Name: agent_work_item; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_work_item (
    id bigint NOT NULL,
    tenant_id bigint,
    owner_user_id bigint,
    super_agent_id bigint NOT NULL,
    thread_id bigint,
    worker_session_id bigint,
    title character varying(256) NOT NULL,
    goal text,
    priority integer DEFAULT 100 NOT NULL,
    status character varying(32) DEFAULT 'QUEUED'::character varying NOT NULL,
    summary text,
    last_progress_at timestamp without time zone,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    trigger_event_id bigint,
    attempt integer DEFAULT 1 NOT NULL,
    blocked_reason character varying(512),
    speculation_key character varying(128),
    actor_type character varying(16),
    actor_id bigint,
    run_mode character varying(16) DEFAULT 'WRITE'::character varying NOT NULL,
    request_source character varying(32),
    source_ref character varying(128),
    idempotency_key character varying(160),
    entity_type character varying(32),
    entity_id bigint,
    scene_id bigint
);


--
-- Name: agent_work_item_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_work_item_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_work_item_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_work_item_id_seq OWNED BY public.agent_work_item.id;


--
-- Name: biz_application; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.biz_application (
    id bigint NOT NULL,
    tenant_id bigint,
    app_key character varying(64) NOT NULL,
    name character varying(128),
    name_key character varying(160),
    description character varying(512),
    description_key character varying(160),
    default_locale character varying(16) DEFAULT 'zh-CN'::character varying NOT NULL,
    icon character varying(256),
    app_type character varying(16) DEFAULT 'CUSTOM'::character varying NOT NULL,
    entry_mode character varying(16) DEFAULT 'WORKBENCH'::character varying NOT NULL,
    entry_key character varying(64),
    owner_user_id bigint,
    sort_order integer DEFAULT 100 NOT NULL,
    config jsonb,
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    entry_url character varying(1024),
    active_rule character varying(256),
    app_version character varying(64),
    compatible_as character varying(128),
    allowed_origins text,
    health_url character varying(1024),
    owner_scope character varying(16) DEFAULT 'USER'::character varying NOT NULL
);


--
-- Name: biz_application_grant; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.biz_application_grant (
    id bigint NOT NULL,
    tenant_id bigint,
    application_id bigint NOT NULL,
    scene_id bigint,
    grantee_user_id bigint NOT NULL,
    run_mode character varying(16) DEFAULT 'WRITE'::character varying NOT NULL,
    scope jsonb,
    expires_at timestamp without time zone,
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: biz_application_grant_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.biz_application_grant_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: biz_application_grant_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.biz_application_grant_id_seq OWNED BY public.biz_application_grant.id;


--
-- Name: biz_application_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.biz_application_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: biz_application_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.biz_application_id_seq OWNED BY public.biz_application.id;


--
-- Name: biz_application_instance; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.biz_application_instance (
    id bigint NOT NULL,
    tenant_id bigint NOT NULL,
    application_id bigint NOT NULL,
    scene_id bigint NOT NULL,
    owner_scope character varying(16) NOT NULL,
    owner_user_id bigint,
    instance_id bigint NOT NULL,
    status character varying(16) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(255),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone,
    system_prompt text,
    capability_specs jsonb,
    instance_config jsonb,
    template_instance_id bigint
);


--
-- Name: biz_application_instance_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.biz_application_instance_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: biz_application_instance_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.biz_application_instance_id_seq OWNED BY public.biz_application_instance.id;


--
-- Name: biz_application_member; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.biz_application_member (
    id bigint NOT NULL,
    tenant_id bigint,
    application_id bigint NOT NULL,
    user_id bigint NOT NULL,
    member_role character varying(16) DEFAULT 'MEMBER'::character varying NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: biz_application_member_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.biz_application_member_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: biz_application_member_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.biz_application_member_id_seq OWNED BY public.biz_application_member.id;


--
-- Name: biz_application_run; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.biz_application_run (
    id bigint NOT NULL,
    tenant_id bigint,
    application_id bigint NOT NULL,
    scene_id bigint NOT NULL,
    trigger_type character varying(16) NOT NULL,
    trigger_key character varying(128),
    idempotency_key character varying(160) NOT NULL,
    requester_user_id bigint,
    work_item_id bigint,
    thread_id bigint,
    run_mode character varying(16) DEFAULT 'READ'::character varying NOT NULL,
    output_locale character varying(16),
    status character varying(32) DEFAULT 'QUEUED'::character varying NOT NULL,
    input jsonb,
    output jsonb,
    error_message text,
    started_at timestamp without time zone,
    finished_at timestamp without time zone,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    attempt integer DEFAULT 0 NOT NULL
);


--
-- Name: biz_application_run_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.biz_application_run_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: biz_application_run_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.biz_application_run_id_seq OWNED BY public.biz_application_run.id;


--
-- Name: biz_application_scene; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.biz_application_scene (
    id bigint NOT NULL,
    tenant_id bigint,
    application_id bigint NOT NULL,
    scene_key character varying(64) NOT NULL,
    name character varying(128),
    name_key character varying(160),
    description character varying(512),
    description_key character varying(160),
    default_locale character varying(16) DEFAULT 'zh-CN'::character varying NOT NULL,
    scene_type character varying(16) NOT NULL,
    config jsonb,
    sort_order integer DEFAULT 100 NOT NULL,
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: biz_application_scene_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.biz_application_scene_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: biz_application_scene_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.biz_application_scene_id_seq OWNED BY public.biz_application_scene.id;


--
-- Name: capability_cli; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.capability_cli (
    id bigint NOT NULL,
    name character varying(200) DEFAULT ''::character varying NOT NULL,
    command_template character varying(500) DEFAULT ''::character varying NOT NULL,
    param_schema jsonb,
    working_dir character varying(500),
    status character varying(20) DEFAULT 'ENABLED'::character varying NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    compress_enabled boolean DEFAULT false NOT NULL,
    access_mode character varying(16) DEFAULT 'READ_WRITE'::character varying NOT NULL,
    security_level character varying(8) DEFAULT 'L1'::character varying NOT NULL,
    approval_scope character varying(8) DEFAULT 'ONCE'::character varying NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    hub_cli_id bigint,
    auto_update boolean DEFAULT false,
    origin_version integer,
    synced_at timestamp without time zone,
    synced_from_version integer
);


--
-- Name: capability_cli_follow; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.capability_cli_follow (
    id bigint NOT NULL,
    tenant_id bigint NOT NULL,
    user_id bigint NOT NULL,
    hub_cli_id bigint NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: capability_cli_follow_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.capability_cli_follow_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: capability_cli_follow_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.capability_cli_follow_id_seq OWNED BY public.capability_cli_follow.id;


--
-- Name: capability_cli_hub; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.capability_cli_hub (
    id bigint NOT NULL,
    tenant_id bigint NOT NULL,
    scope_kind character varying(20) NOT NULL,
    source_cli_id bigint NOT NULL,
    publisher_user_id bigint,
    name character varying(255) NOT NULL,
    description text,
    command_template text NOT NULL,
    param_schema jsonb,
    working_dir character varying(512),
    compress_enabled boolean DEFAULT false,
    access_mode character varying(32),
    security_level character varying(32),
    approval_scope character varying(32),
    version integer DEFAULT 1 NOT NULL,
    source_version integer,
    install_count integer DEFAULT 0 NOT NULL,
    follow_count integer DEFAULT 0 NOT NULL,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_cli_hub_scope_kind CHECK (scope_kind IN ('PLATFORM', 'ENTERPRISE'))
);


--
-- Name: capability_cli_hub_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.capability_cli_hub_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: capability_cli_hub_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.capability_cli_hub_id_seq OWNED BY public.capability_cli_hub.id;


--
-- Name: capability_cli_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.capability_cli_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: capability_cli_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.capability_cli_id_seq OWNED BY public.capability_cli.id;


--
-- Name: capability_mcp; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.capability_mcp (
    id bigint NOT NULL,
    name character varying(200) DEFAULT ''::character varying NOT NULL,
    description text,
    server_url character varying(500) DEFAULT ''::character varying NOT NULL,
    server_type character varying(20) DEFAULT 'stdio'::character varying NOT NULL,
    auth_config jsonb,
    tool_definitions jsonb,
    status character varying(20) DEFAULT 'ENABLED'::character varying NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    compress_enabled boolean DEFAULT false NOT NULL,
    access_mode character varying(16) DEFAULT 'READ_WRITE'::character varying NOT NULL,
    security_level character varying(8) DEFAULT 'L1'::character varying NOT NULL,
    approval_scope character varying(8) DEFAULT 'ONCE'::character varying NOT NULL,
    hub_mcp_id bigint,
    auto_update boolean DEFAULT false,
    origin_version integer,
    synced_at timestamp without time zone,
    capability_key character varying(64)
);


--
-- Name: capability_mcp_follow; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.capability_mcp_follow (
    id bigint NOT NULL,
    tenant_id bigint NOT NULL,
    user_id bigint NOT NULL,
    hub_mcp_id bigint NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: capability_mcp_follow_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.capability_mcp_follow_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: capability_mcp_follow_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.capability_mcp_follow_id_seq OWNED BY public.capability_mcp_follow.id;


--
-- Name: capability_mcp_hub; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.capability_mcp_hub (
    id bigint NOT NULL,
    tenant_id bigint NOT NULL,
    source_mcp_id bigint,
    publisher_user_id bigint,
    name character varying(128) DEFAULT ''::character varying NOT NULL,
    description character varying(512),
    server_url character varying(500) DEFAULT ''::character varying NOT NULL,
    server_type character varying(64) DEFAULT ''::character varying NOT NULL,
    auth_config text,
    tool_definitions text,
    compress_enabled boolean,
    access_mode character varying(20),
    security_level character varying(20),
    approval_scope character varying(20),
    version integer DEFAULT 1 NOT NULL,
    source_version integer,
    install_count integer DEFAULT 0 NOT NULL,
    follow_count integer DEFAULT 0 NOT NULL,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    scope_kind character varying(20) DEFAULT 'TENANT'::character varying NOT NULL,
    CONSTRAINT ck_mcp_hub_scope_kind CHECK (scope_kind IN ('PLATFORM', 'ENTERPRISE'))
);


--
-- Name: capability_mcp_hub_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.capability_mcp_hub_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: capability_mcp_hub_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.capability_mcp_hub_id_seq OWNED BY public.capability_mcp_hub.id;


--
-- Name: capability_mcp_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.capability_mcp_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: capability_mcp_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.capability_mcp_id_seq OWNED BY public.capability_mcp.id;


--
-- Name: capability_skill; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.capability_skill (
    id bigint NOT NULL,
    name character varying(200) DEFAULT ''::character varying NOT NULL,
    description text,
    definition jsonb,
    status character varying(20) DEFAULT 'ENABLED'::character varying NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    visibility character varying(20) DEFAULT 'PRIVATE'::character varying NOT NULL,
    origin_skill_id bigint,
    install_count integer DEFAULT 0 NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    origin_version integer,
    auto_update boolean DEFAULT false NOT NULL,
    synced_at timestamp without time zone,
    synced_from_version integer,
    hub_skill_id bigint
);


--
-- Name: capability_skill_follow; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.capability_skill_follow (
    id bigint NOT NULL,
    tenant_id bigint NOT NULL,
    user_id bigint NOT NULL,
    hub_skill_id bigint NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: capability_skill_follow_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.capability_skill_follow_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: capability_skill_follow_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.capability_skill_follow_id_seq OWNED BY public.capability_skill_follow.id;


--
-- Name: capability_skill_hub; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.capability_skill_hub (
    id bigint NOT NULL,
    tenant_id bigint NOT NULL,
    source_skill_id bigint,
    publisher_user_id bigint,
    name character varying(200) DEFAULT ''::character varying NOT NULL,
    description text,
    definition jsonb,
    version integer DEFAULT 1 NOT NULL,
    source_version integer,
    install_count integer DEFAULT 0 NOT NULL,
    follow_count integer DEFAULT 0 NOT NULL,
    delete_flag smallint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    scope_kind character varying(20) DEFAULT 'TENANT'::character varying NOT NULL,
    CONSTRAINT ck_skill_hub_scope_kind CHECK (scope_kind IN ('PLATFORM', 'ENTERPRISE'))
);


--
-- Name: capability_skill_hub_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.capability_skill_hub_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: capability_skill_hub_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.capability_skill_hub_id_seq OWNED BY public.capability_skill_hub.id;


--
-- Name: capability_skill_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.capability_skill_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: capability_skill_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.capability_skill_id_seq OWNED BY public.capability_skill.id;


--
-- Name: capability_skill_sync_run; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.capability_skill_sync_run (
    id bigint NOT NULL,
    trigger_type character varying(20) NOT NULL,
    status character varying(20) DEFAULT 'RUNNING'::character varying NOT NULL,
    scanned_count integer DEFAULT 0 NOT NULL,
    handled integer DEFAULT 0 NOT NULL,
    updated integer DEFAULT 0 NOT NULL,
    skipped integer DEFAULT 0 NOT NULL,
    batch_size integer,
    detail jsonb,
    skip_reason character varying(255),
    error_message text,
    elapsed_ms bigint,
    started_at timestamp without time zone DEFAULT now() NOT NULL,
    finished_at timestamp without time zone,
    remark character varying(500),
    delete_flag smallint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: capability_skill_sync_run_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.capability_skill_sync_run_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: capability_skill_sync_run_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.capability_skill_sync_run_id_seq OWNED BY public.capability_skill_sync_run.id;


--
-- Name: im_conversation; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.im_conversation (
    id bigint NOT NULL,
    tenant_id bigint,
    type character varying(16) DEFAULT 'DM'::character varying NOT NULL,
    title character varying(1024),
    purpose character varying(512),
    owner_user_id bigint,
    thread_id bigint,
    gate_config jsonb,
    last_seq bigint DEFAULT 0 NOT NULL,
    last_message_id bigint,
    last_message_at timestamp without time zone,
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    pinned_message_id bigint,
    biz_type character varying(32),
    biz_id bigint,
    biz_purpose character varying(32),
    biz_key character varying(128),
    locale character varying(16)
);


--
-- Name: im_conversation_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.im_conversation_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: im_conversation_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.im_conversation_id_seq OWNED BY public.im_conversation.id;


--
-- Name: im_conversation_setting; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.im_conversation_setting (
    id bigint NOT NULL,
    tenant_id bigint,
    conversation_id bigint NOT NULL,
    user_id bigint NOT NULL,
    pinned boolean DEFAULT false NOT NULL,
    muted boolean DEFAULT false NOT NULL,
    remark character varying(256),
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    hidden boolean DEFAULT false NOT NULL,
    cleared_seq bigint DEFAULT 0 NOT NULL
);


--
-- Name: im_conversation_setting_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.im_conversation_setting_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: im_conversation_setting_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.im_conversation_setting_id_seq OWNED BY public.im_conversation_setting.id;


--
-- Name: im_message; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.im_message (
    id bigint NOT NULL,
    tenant_id bigint,
    conversation_id bigint NOT NULL,
    seq bigint NOT NULL,
    sender_type character varying(16) NOT NULL,
    sender_id bigint,
    client_msg_id character varying(64),
    type character varying(16) DEFAULT 'TEXT'::character varying NOT NULL,
    content jsonb,
    reply_to_id bigint,
    mentions jsonb,
    status character varying(16) DEFAULT 'SENT'::character varying NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    actor_type character varying(16),
    actor_id bigint
);


--
-- Name: im_message_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.im_message_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: im_message_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.im_message_id_seq OWNED BY public.im_message.id;


--
-- Name: im_notification; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.im_notification (
    id bigint NOT NULL,
    tenant_id bigint,
    user_id bigint NOT NULL,
    type character varying(32) NOT NULL,
    title_key character varying(160),
    body_key character varying(160),
    payload jsonb,
    source_type character varying(32),
    source_id bigint,
    read_flag boolean DEFAULT false NOT NULL,
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: im_notification_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.im_notification_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: im_notification_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.im_notification_id_seq OWNED BY public.im_notification.id;


--
-- Name: im_participant; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.im_participant (
    id bigint NOT NULL,
    tenant_id bigint,
    conversation_id bigint NOT NULL,
    participant_type character varying(16) NOT NULL,
    participant_id bigint NOT NULL,
    role character varying(16) DEFAULT 'MEMBER'::character varying NOT NULL,
    display_name character varying(128),
    muted boolean DEFAULT false NOT NULL,
    joined_at timestamp without time zone DEFAULT now() NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    auto_added boolean DEFAULT false NOT NULL
);


--
-- Name: im_participant_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.im_participant_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: im_participant_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.im_participant_id_seq OWNED BY public.im_participant.id;


--
-- Name: im_read_cursor; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.im_read_cursor (
    id bigint NOT NULL,
    tenant_id bigint,
    conversation_id bigint NOT NULL,
    user_id bigint NOT NULL,
    device_id character varying(64) DEFAULT 'default'::character varying NOT NULL,
    last_read_seq bigint DEFAULT 0 NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: im_read_cursor_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.im_read_cursor_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: im_read_cursor_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.im_read_cursor_id_seq OWNED BY public.im_read_cursor.id;


--
-- Name: pm_project; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pm_project (
    id bigint NOT NULL,
    tenant_id bigint,
    project_key character varying(64) NOT NULL,
    name character varying(128) NOT NULL,
    description text,
    owner_user_id bigint NOT NULL,
    visibility character varying(16) DEFAULT 'TENANT'::character varying NOT NULL,
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    start_date date,
    end_date date,
    requirement_seq bigint DEFAULT 0 NOT NULL,
    config jsonb,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    owner_scope character varying(16) DEFAULT 'USER'::character varying NOT NULL
);


--
-- Name: pm_project_analysis_batch; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pm_project_analysis_batch (
    id bigint NOT NULL,
    tenant_id bigint,
    project_id bigint NOT NULL,
    batch_key character varying(64) NOT NULL,
    status character varying(32) DEFAULT 'PENDING'::character varying NOT NULL,
    event_count integer DEFAULT 0 NOT NULL,
    char_count integer DEFAULT 0 NOT NULL,
    canonical_session_id bigint,
    run_id bigint,
    attempts integer DEFAULT 0 NOT NULL,
    next_retry_at timestamp without time zone,
    error_message character varying(2000),
    started_at timestamp without time zone,
    finished_at timestamp without time zone,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: pm_project_analysis_batch_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.pm_project_analysis_batch_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: pm_project_analysis_batch_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.pm_project_analysis_batch_id_seq OWNED BY public.pm_project_analysis_batch.id;


--
-- Name: pm_project_assistant_config; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pm_project_assistant_config (
    id bigint NOT NULL,
    tenant_id bigint,
    project_id bigint NOT NULL,
    auto_analyze boolean DEFAULT false NOT NULL,
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: pm_project_assistant_config_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.pm_project_assistant_config_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: pm_project_assistant_config_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.pm_project_assistant_config_id_seq OWNED BY public.pm_project_assistant_config.id;


--
-- Name: pm_project_assistant_session; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pm_project_assistant_session (
    id bigint NOT NULL,
    tenant_id bigint,
    project_id bigint NOT NULL,
    session_id bigint NOT NULL,
    canonical_session_id bigint,
    requester_user_id bigint,
    session_role character varying(16) DEFAULT 'FORK'::character varying NOT NULL,
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: pm_project_assistant_session_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.pm_project_assistant_session_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: pm_project_assistant_session_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.pm_project_assistant_session_id_seq OWNED BY public.pm_project_assistant_session.id;


--
-- Name: pm_project_context_event; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pm_project_context_event (
    id bigint NOT NULL,
    tenant_id bigint,
    project_id bigint NOT NULL,
    requirement_id bigint,
    event_type character varying(32) NOT NULL,
    summary text NOT NULL,
    source_session_id bigint,
    canonical_session_id bigint,
    actor_user_id bigint,
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    analysis_status character varying(32) DEFAULT 'PENDING'::character varying NOT NULL,
    analysis_batch_id character varying(64),
    analysis_run_id bigint,
    analysis_attempts integer DEFAULT 0 NOT NULL,
    analysis_next_retry_at timestamp without time zone,
    analysis_processed_at timestamp without time zone
);


--
-- Name: pm_project_context_event_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.pm_project_context_event_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: pm_project_context_event_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.pm_project_context_event_id_seq OWNED BY public.pm_project_context_event.id;


--
-- Name: pm_project_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.pm_project_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: pm_project_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.pm_project_id_seq OWNED BY public.pm_project.id;


--
-- Name: pm_project_member; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pm_project_member (
    id bigint NOT NULL,
    tenant_id bigint,
    project_id bigint NOT NULL,
    user_id bigint NOT NULL,
    member_role character varying(16) DEFAULT 'MEMBER'::character varying NOT NULL,
    joined_at timestamp without time zone DEFAULT now() NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: pm_project_member_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.pm_project_member_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: pm_project_member_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.pm_project_member_id_seq OWNED BY public.pm_project_member.id;


--
-- Name: pm_requirement; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pm_requirement (
    id bigint NOT NULL,
    tenant_id bigint,
    project_id bigint NOT NULL,
    requirement_key character varying(64) NOT NULL,
    title character varying(256) NOT NULL,
    description text,
    status character varying(32) DEFAULT 'DRAFT'::character varying NOT NULL,
    priority integer DEFAULT 100 NOT NULL,
    owner_user_id bigint,
    assignee_user_id bigint,
    due_date date,
    source_conversation_id bigint,
    tags jsonb,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    start_date date
);


--
-- Name: pm_requirement_activity; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pm_requirement_activity (
    id bigint NOT NULL,
    tenant_id bigint,
    requirement_id bigint NOT NULL,
    actor_user_id bigint,
    activity_type character varying(32) NOT NULL,
    from_value character varying(128),
    to_value character varying(128),
    detail jsonb,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    actor_type character varying(16) DEFAULT 'USER'::character varying NOT NULL,
    actor_name character varying(64)
);


--
-- Name: pm_requirement_activity_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.pm_requirement_activity_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: pm_requirement_activity_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.pm_requirement_activity_id_seq OWNED BY public.pm_requirement_activity.id;


--
-- Name: pm_requirement_comment; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pm_requirement_comment (
    id bigint NOT NULL,
    tenant_id bigint NOT NULL,
    requirement_id bigint NOT NULL,
    user_id bigint,
    content text NOT NULL,
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    attachments text,
    author_type character varying(16) DEFAULT 'USER'::character varying NOT NULL,
    author_name character varying(64),
    parent_comment_id bigint,
    source_session_id bigint,
    source_run_id bigint,
    source_batch_id character varying(64),
    action_key character varying(128)
);


--
-- Name: pm_requirement_comment_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.pm_requirement_comment_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: pm_requirement_comment_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.pm_requirement_comment_id_seq OWNED BY public.pm_requirement_comment.id;


--
-- Name: pm_requirement_comment_mention; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pm_requirement_comment_mention (
    id bigint NOT NULL,
    tenant_id bigint,
    comment_id bigint NOT NULL,
    mention_type character varying(16) NOT NULL,
    target_user_id bigint,
    target_agent_id bigint,
    status character varying(32) DEFAULT 'PENDING'::character varying NOT NULL,
    processed_at timestamp without time zone,
    reply_comment_id bigint,
    error_message character varying(2000),
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    next_retry_at timestamp without time zone
);


--
-- Name: pm_requirement_comment_mention_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.pm_requirement_comment_mention_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: pm_requirement_comment_mention_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.pm_requirement_comment_mention_id_seq OWNED BY public.pm_requirement_comment_mention.id;


--
-- Name: pm_requirement_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.pm_requirement_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: pm_requirement_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.pm_requirement_id_seq OWNED BY public.pm_requirement.id;


--
-- Name: sys_audit_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sys_audit_log (
    id bigint NOT NULL,
    user_id bigint,
    username character varying(100),
    action character varying(64) NOT NULL,
    resource_type character varying(64),
    resource_id character varying(128),
    detail text,
    ip_address character varying(45),
    user_agent character varying(500),
    success boolean DEFAULT true NOT NULL,
    error_message text,
    created_at timestamp without time zone DEFAULT now(),
    delete_flag smallint DEFAULT 0 NOT NULL,
    tenant_id bigint
);


--
-- Name: sys_audit_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sys_audit_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sys_audit_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sys_audit_log_id_seq OWNED BY public.sys_audit_log.id;


--
-- Name: sys_i18n_text; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sys_i18n_text (
    id bigint NOT NULL,
    tenant_id bigint NOT NULL,
    message_key character varying(160) NOT NULL,
    locale character varying(16) NOT NULL,
    text text NOT NULL,
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: sys_i18n_text_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sys_i18n_text_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sys_i18n_text_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sys_i18n_text_id_seq OWNED BY public.sys_i18n_text.id;


--
-- Name: sys_permission; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sys_permission (
    id bigint NOT NULL,
    name character varying(100) NOT NULL,
    code character varying(100) NOT NULL,
    type character varying(20) DEFAULT 'BUTTON'::character varying NOT NULL,
    parent_id bigint,
    sort integer DEFAULT 0,
    description character varying(255),
    status character varying(20) DEFAULT 'ACTIVE'::character varying,
    remark character varying(500),
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone
);


--
-- Name: sys_permission_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sys_permission_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sys_permission_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sys_permission_id_seq OWNED BY public.sys_permission.id;


--
-- Name: sys_role; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sys_role (
    id bigint NOT NULL,
    name character varying(50) NOT NULL,
    code character varying(50) NOT NULL,
    description character varying(255),
    status character varying(20) DEFAULT 'ACTIVE'::character varying,
    remark character varying(500),
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone,
    tenant_id bigint
);


--
-- Name: sys_role_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sys_role_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sys_role_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sys_role_id_seq OWNED BY public.sys_role.id;


--
-- Name: sys_role_permission; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sys_role_permission (
    id bigint NOT NULL,
    role_id bigint NOT NULL,
    permission_id bigint NOT NULL,
    status character varying(20) DEFAULT 'ACTIVE'::character varying,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone
);


--
-- Name: sys_role_permission_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sys_role_permission_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sys_role_permission_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sys_role_permission_id_seq OWNED BY public.sys_role_permission.id;


--
-- Name: sys_tenant; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sys_tenant (
    id bigint NOT NULL,
    code character varying(50) NOT NULL,
    name character varying(100) NOT NULL,
    pid bigint,
    sort_order integer DEFAULT 0 NOT NULL,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(500),
    delete_flag smallint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    current_instance_id bigint,
    default_locale character varying(16) DEFAULT 'zh-CN'::character varying NOT NULL,
    timezone character varying(64) DEFAULT 'Asia/Shanghai'::character varying NOT NULL,
    tenant_kind character varying(20) NOT NULL,
    root_enterprise_id bigint,
    path character varying(500) NOT NULL,
    depth integer NOT NULL,
    CONSTRAINT ck_sys_tenant_enterprise_parent CHECK ((((tenant_kind)::text <> 'ENTERPRISE'::text) OR (pid = 1))),
    CONSTRAINT ck_sys_tenant_kind CHECK (tenant_kind IN ('PLATFORM', 'ENTERPRISE', 'ORGANIZATION')),
    CONSTRAINT ck_sys_tenant_org_parent CHECK ((((tenant_kind)::text <> 'ORGANIZATION'::text) OR ((pid IS NOT NULL) AND (pid <> 1)))),
    CONSTRAINT ck_sys_tenant_platform_root CHECK ((((id = 1) AND ((tenant_kind)::text = 'PLATFORM'::text) AND (pid IS NULL)) OR ((id <> 1) AND ((tenant_kind)::text <> 'PLATFORM'::text)))),
    CONSTRAINT ck_sys_tenant_root_enterprise CHECK (((((tenant_kind)::text = 'PLATFORM'::text) AND (root_enterprise_id IS NULL)) OR (((tenant_kind)::text <> 'PLATFORM'::text) AND (root_enterprise_id IS NOT NULL))))
);


--
-- Name: sys_tenant_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sys_tenant_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sys_tenant_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sys_tenant_id_seq OWNED BY public.sys_tenant.id;


--
-- Name: sys_user_locale; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sys_user_locale (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    tenant_id bigint NOT NULL,
    locale character varying(16) DEFAULT 'zh-CN'::character varying NOT NULL,
    timezone character varying(64) DEFAULT 'Asia/Shanghai'::character varying NOT NULL,
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: sys_user_locale_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sys_user_locale_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sys_user_locale_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sys_user_locale_id_seq OWNED BY public.sys_user_locale.id;


--
-- Name: sys_user_role; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sys_user_role (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    role_id bigint NOT NULL,
    status character varying(20) DEFAULT 'ACTIVE'::character varying,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone,
    tenant_id bigint
);


--
-- Name: sys_user_role_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sys_user_role_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sys_user_role_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sys_user_role_id_seq OWNED BY public.sys_user_role.id;


--
-- Name: sys_user_tenant; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sys_user_tenant (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    tenant_id bigint NOT NULL,
    visibility character varying(20) DEFAULT 'TENANT'::character varying NOT NULL,
    is_current boolean DEFAULT false NOT NULL,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(500),
    delete_flag smallint DEFAULT 0 NOT NULL,
    created_by character varying(100),
    updated_by character varying(100),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: sys_user_tenant_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sys_user_tenant_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sys_user_tenant_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sys_user_tenant_id_seq OWNED BY public.sys_user_tenant.id;


--
-- Name: system_dic; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.system_dic (
    id bigint NOT NULL,
    dic_type character varying(64) NOT NULL,
    code character varying(64) NOT NULL,
    name_cn character varying(128) NOT NULL,
    name_en character varying(128) NOT NULL,
    sort_no integer DEFAULT 0 NOT NULL,
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    remark character varying(512),
    delete_flag boolean DEFAULT false NOT NULL,
    created_by character varying(64),
    updated_by character varying(64),
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: system_dic_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.system_dic_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: system_dic_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.system_dic_id_seq OWNED BY public.system_dic.id;


--
-- Name: agent_api_key id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_api_key ALTER COLUMN id SET DEFAULT nextval('public.agent_api_key_id_seq'::regclass);


--
-- Name: agent_background_job id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_background_job ALTER COLUMN id SET DEFAULT nextval('public.agent_background_job_id_seq'::regclass);


--
-- Name: agent_channel_binding id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_channel_binding ALTER COLUMN id SET DEFAULT nextval('public.agent_channel_binding_id_seq'::regclass);


--
-- Name: agent_chat_share id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_chat_share ALTER COLUMN id SET DEFAULT nextval('public.agent_chat_share_id_seq'::regclass);


--
-- Name: agent_compact_record id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_compact_record ALTER COLUMN id SET DEFAULT nextval('public.agent_compact_record_id_seq'::regclass);


--
-- Name: agent_completions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_completions ALTER COLUMN id SET DEFAULT nextval('public.agent_completions_id_seq'::regclass);


--
-- Name: agent_completions_call id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_completions_call ALTER COLUMN id SET DEFAULT nextval('public.agent_completions_call_id_seq'::regclass);


--
-- Name: agent_completions_prompt id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_completions_prompt ALTER COLUMN id SET DEFAULT nextval('public.agent_completions_prompt_id_seq'::regclass);


--
-- Name: agent_device id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_device ALTER COLUMN id SET DEFAULT nextval('public.agent_device_id_seq'::regclass);


--
-- Name: agent_device_browser_bookmark id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_device_browser_bookmark ALTER COLUMN id SET DEFAULT nextval('public.agent_device_browser_bookmark_id_seq'::regclass);


--
-- Name: agent_device_browser_history id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_device_browser_history ALTER COLUMN id SET DEFAULT nextval('public.agent_device_browser_history_id_seq'::regclass);


--
-- Name: agent_device_connection id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_device_connection ALTER COLUMN id SET DEFAULT nextval('public.agent_local_runtime_id_seq'::regclass);


--
-- Name: agent_device_session id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_device_session ALTER COLUMN id SET DEFAULT nextval('public.agent_local_session_id_seq'::regclass);


--
-- Name: agent_device_task id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_device_task ALTER COLUMN id SET DEFAULT nextval('public.agent_local_task_id_seq'::regclass);


--
-- Name: agent_device_task_delivery id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_device_task_delivery ALTER COLUMN id SET DEFAULT nextval('public.agent_local_task_delivery_id_seq'::regclass);


--
-- Name: agent_device_tool id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_device_tool ALTER COLUMN id SET DEFAULT nextval('public.agent_local_tool_id_seq'::regclass);


--
-- Name: agent_device_tool_run id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_device_tool_run ALTER COLUMN id SET DEFAULT nextval('public.agent_local_tool_run_id_seq'::regclass);


--
-- Name: agent_document id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_document ALTER COLUMN id SET DEFAULT nextval('public.agent_document_id_seq'::regclass);


--
-- Name: agent_document_comment id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_document_comment ALTER COLUMN id SET DEFAULT nextval('public.agent_document_comment_id_seq'::regclass);


--
-- Name: agent_document_folder id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_document_folder ALTER COLUMN id SET DEFAULT nextval('public.agent_document_folder_id_seq'::regclass);


--
-- Name: agent_entity_binding id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_entity_binding ALTER COLUMN id SET DEFAULT nextval('public.agent_entity_binding_id_seq'::regclass);


--
-- Name: agent_event id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_event ALTER COLUMN id SET DEFAULT nextval('public.agent_event_id_seq'::regclass);


--
-- Name: agent_event_delivery id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_event_delivery ALTER COLUMN id SET DEFAULT nextval('public.agent_event_delivery_id_seq'::regclass);


--
-- Name: agent_file_store id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_file_store ALTER COLUMN id SET DEFAULT nextval('public.agent_file_store_id_seq'::regclass);


--
-- Name: agent_identity_provider id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_identity_provider ALTER COLUMN id SET DEFAULT nextval('public.agent_identity_provider_id_seq'::regclass);


--
-- Name: agent_input_message id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_input_message ALTER COLUMN id SET DEFAULT nextval('public.agent_input_message_id_seq'::regclass);


--
-- Name: agent_instance id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_instance ALTER COLUMN id SET DEFAULT nextval('public.agent_instance_id_seq'::regclass);


--
-- Name: agent_instance_capability id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_instance_capability ALTER COLUMN id SET DEFAULT nextval('public.agent_instance_capability_id_seq'::regclass);


--
-- Name: agent_llm_interaction_record id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_llm_interaction_record ALTER COLUMN id SET DEFAULT nextval('public.agent_llm_interaction_record_id_seq'::regclass);


--
-- Name: agent_memory id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_memory ALTER COLUMN id SET DEFAULT nextval('public.agent_memory_id_seq'::regclass);


--
-- Name: agent_message_feedback id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_message_feedback ALTER COLUMN id SET DEFAULT nextval('public.agent_message_feedback_id_seq'::regclass);


--
-- Name: agent_model_provider id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_model_provider ALTER COLUMN id SET DEFAULT nextval('public.agent_model_provider_id_seq'::regclass);


--
-- Name: agent_model_route id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_model_route ALTER COLUMN id SET DEFAULT nextval('public.agent_model_route_id_seq'::regclass);


--
-- Name: agent_outbound_message id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_outbound_message ALTER COLUMN id SET DEFAULT nextval('public.agent_outbound_message_id_seq'::regclass);


--
-- Name: agent_pending_clarification id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_pending_clarification ALTER COLUMN id SET DEFAULT nextval('public.agent_pending_clarification_id_seq'::regclass);


--
-- Name: agent_pending_wait id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_pending_wait ALTER COLUMN id SET DEFAULT nextval('public.agent_pending_wait_id_seq'::regclass);


--
-- Name: agent_router_fork id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_router_fork ALTER COLUMN id SET DEFAULT nextval('public.agent_router_fork_id_seq'::regclass);


--
-- Name: agent_run id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_run ALTER COLUMN id SET DEFAULT nextval('public.agent_run_id_seq'::regclass);


--
-- Name: agent_run_suspension id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_run_suspension ALTER COLUMN id SET DEFAULT nextval('public.agent_run_suspension_id_seq'::regclass);


--
-- Name: agent_session id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_session ALTER COLUMN id SET DEFAULT nextval('public.agent_session_id_seq'::regclass);


--
-- Name: agent_session_cleanup_run id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_session_cleanup_run ALTER COLUMN id SET DEFAULT nextval('public.agent_session_cleanup_run_id_seq'::regclass);


--
-- Name: agent_session_input id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_session_input ALTER COLUMN id SET DEFAULT nextval('public.agent_session_input_id_seq'::regclass);


--
-- Name: agent_session_notification id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_session_notification ALTER COLUMN id SET DEFAULT nextval('public.agent_session_notification_id_seq'::regclass);


--
-- Name: agent_session_todo id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_session_todo ALTER COLUMN id SET DEFAULT nextval('public.agent_session_todo_id_seq'::regclass);


--
-- Name: agent_sso_identity id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_sso_identity ALTER COLUMN id SET DEFAULT nextval('public.agent_sso_identity_id_seq'::regclass);


--
-- Name: agent_sub_agent_report id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_sub_agent_report ALTER COLUMN id SET DEFAULT nextval('public.agent_sub_agent_report_id_seq'::regclass);


--
-- Name: agent_sub_agent_run id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_sub_agent_run ALTER COLUMN id SET DEFAULT nextval('public.agent_sub_agent_run_id_seq'::regclass);


--
-- Name: agent_sub_agent_run_message id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_sub_agent_run_message ALTER COLUMN id SET DEFAULT nextval('public.agent_sub_agent_run_message_id_seq'::regclass);


--
-- Name: agent_super_agent id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_super_agent ALTER COLUMN id SET DEFAULT nextval('public.agent_super_agent_id_seq'::regclass);


--
-- Name: agent_system_config id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_system_config ALTER COLUMN id SET DEFAULT nextval('public.agent_system_config_id_seq'::regclass);


--
-- Name: agent_task id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_task ALTER COLUMN id SET DEFAULT nextval('public.agent_task_id_seq'::regclass);


--
-- Name: agent_task_artifact id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_task_artifact ALTER COLUMN id SET DEFAULT nextval('public.agent_task_artifact_id_seq'::regclass);


--
-- Name: agent_task_automation id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_task_automation ALTER COLUMN id SET DEFAULT nextval('public.agent_task_automation_id_seq'::regclass);


--
-- Name: agent_task_automation_log id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_task_automation_log ALTER COLUMN id SET DEFAULT nextval('public.agent_task_automation_log_id_seq'::regclass);


--
-- Name: agent_thread id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_thread ALTER COLUMN id SET DEFAULT nextval('public.agent_thread_id_seq'::regclass);


--
-- Name: agent_thread_subscription id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_thread_subscription ALTER COLUMN id SET DEFAULT nextval('public.agent_thread_subscription_id_seq'::regclass);


--
-- Name: agent_timeline id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_timeline ALTER COLUMN id SET DEFAULT nextval('public.agent_timeline_id_seq'::regclass);


--
-- Name: agent_tool_approval id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_tool_approval ALTER COLUMN id SET DEFAULT nextval('public.agent_tool_approval_id_seq'::regclass);


--
-- Name: agent_tool_approval_grant id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_tool_approval_grant ALTER COLUMN id SET DEFAULT nextval('public.agent_tool_approval_grant_id_seq'::regclass);


--
-- Name: agent_tool_call_record id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_tool_call_record ALTER COLUMN id SET DEFAULT nextval('public.agent_tool_call_record_id_seq'::regclass);


--
-- Name: agent_user id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_user ALTER COLUMN id SET DEFAULT nextval('public.agent_user_id_seq'::regclass);


--
-- Name: agent_user_in_loop_record id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_user_in_loop_record ALTER COLUMN id SET DEFAULT nextval('public.agent_user_in_loop_record_id_seq'::regclass);


--
-- Name: agent_user_preference id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_user_preference ALTER COLUMN id SET DEFAULT nextval('public.agent_user_preference_id_seq'::regclass);


--
-- Name: agent_user_token id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_user_token ALTER COLUMN id SET DEFAULT nextval('public.agent_user_token_id_seq'::regclass);


--
-- Name: agent_watchdog_run id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_watchdog_run ALTER COLUMN id SET DEFAULT nextval('public.agent_watchdog_run_id_seq'::regclass);


--
-- Name: agent_work_item id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_work_item ALTER COLUMN id SET DEFAULT nextval('public.agent_work_item_id_seq'::regclass);


--
-- Name: biz_application id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.biz_application ALTER COLUMN id SET DEFAULT nextval('public.biz_application_id_seq'::regclass);


--
-- Name: biz_application_grant id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.biz_application_grant ALTER COLUMN id SET DEFAULT nextval('public.biz_application_grant_id_seq'::regclass);


--
-- Name: biz_application_instance id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.biz_application_instance ALTER COLUMN id SET DEFAULT nextval('public.biz_application_instance_id_seq'::regclass);


--
-- Name: biz_application_member id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.biz_application_member ALTER COLUMN id SET DEFAULT nextval('public.biz_application_member_id_seq'::regclass);


--
-- Name: biz_application_run id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.biz_application_run ALTER COLUMN id SET DEFAULT nextval('public.biz_application_run_id_seq'::regclass);


--
-- Name: biz_application_scene id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.biz_application_scene ALTER COLUMN id SET DEFAULT nextval('public.biz_application_scene_id_seq'::regclass);


--
-- Name: capability_cli id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.capability_cli ALTER COLUMN id SET DEFAULT nextval('public.capability_cli_id_seq'::regclass);


--
-- Name: capability_cli_follow id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.capability_cli_follow ALTER COLUMN id SET DEFAULT nextval('public.capability_cli_follow_id_seq'::regclass);


--
-- Name: capability_cli_hub id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.capability_cli_hub ALTER COLUMN id SET DEFAULT nextval('public.capability_cli_hub_id_seq'::regclass);


--
-- Name: capability_mcp id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.capability_mcp ALTER COLUMN id SET DEFAULT nextval('public.capability_mcp_id_seq'::regclass);


--
-- Name: capability_mcp_follow id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.capability_mcp_follow ALTER COLUMN id SET DEFAULT nextval('public.capability_mcp_follow_id_seq'::regclass);


--
-- Name: capability_mcp_hub id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.capability_mcp_hub ALTER COLUMN id SET DEFAULT nextval('public.capability_mcp_hub_id_seq'::regclass);


--
-- Name: capability_skill id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.capability_skill ALTER COLUMN id SET DEFAULT nextval('public.capability_skill_id_seq'::regclass);


--
-- Name: capability_skill_follow id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.capability_skill_follow ALTER COLUMN id SET DEFAULT nextval('public.capability_skill_follow_id_seq'::regclass);


--
-- Name: capability_skill_hub id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.capability_skill_hub ALTER COLUMN id SET DEFAULT nextval('public.capability_skill_hub_id_seq'::regclass);


--
-- Name: capability_skill_sync_run id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.capability_skill_sync_run ALTER COLUMN id SET DEFAULT nextval('public.capability_skill_sync_run_id_seq'::regclass);


--
-- Name: im_conversation id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.im_conversation ALTER COLUMN id SET DEFAULT nextval('public.im_conversation_id_seq'::regclass);


--
-- Name: im_conversation_setting id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.im_conversation_setting ALTER COLUMN id SET DEFAULT nextval('public.im_conversation_setting_id_seq'::regclass);


--
-- Name: im_message id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.im_message ALTER COLUMN id SET DEFAULT nextval('public.im_message_id_seq'::regclass);


--
-- Name: im_notification id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.im_notification ALTER COLUMN id SET DEFAULT nextval('public.im_notification_id_seq'::regclass);


--
-- Name: im_participant id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.im_participant ALTER COLUMN id SET DEFAULT nextval('public.im_participant_id_seq'::regclass);


--
-- Name: im_read_cursor id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.im_read_cursor ALTER COLUMN id SET DEFAULT nextval('public.im_read_cursor_id_seq'::regclass);


--
-- Name: pm_project id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_project ALTER COLUMN id SET DEFAULT nextval('public.pm_project_id_seq'::regclass);


--
-- Name: pm_project_analysis_batch id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_project_analysis_batch ALTER COLUMN id SET DEFAULT nextval('public.pm_project_analysis_batch_id_seq'::regclass);


--
-- Name: pm_project_assistant_config id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_project_assistant_config ALTER COLUMN id SET DEFAULT nextval('public.pm_project_assistant_config_id_seq'::regclass);


--
-- Name: pm_project_assistant_session id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_project_assistant_session ALTER COLUMN id SET DEFAULT nextval('public.pm_project_assistant_session_id_seq'::regclass);


--
-- Name: pm_project_context_event id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_project_context_event ALTER COLUMN id SET DEFAULT nextval('public.pm_project_context_event_id_seq'::regclass);


--
-- Name: pm_project_member id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_project_member ALTER COLUMN id SET DEFAULT nextval('public.pm_project_member_id_seq'::regclass);


--
-- Name: pm_requirement id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_requirement ALTER COLUMN id SET DEFAULT nextval('public.pm_requirement_id_seq'::regclass);


--
-- Name: pm_requirement_activity id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_requirement_activity ALTER COLUMN id SET DEFAULT nextval('public.pm_requirement_activity_id_seq'::regclass);


--
-- Name: pm_requirement_comment id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_requirement_comment ALTER COLUMN id SET DEFAULT nextval('public.pm_requirement_comment_id_seq'::regclass);


--
-- Name: pm_requirement_comment_mention id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_requirement_comment_mention ALTER COLUMN id SET DEFAULT nextval('public.pm_requirement_comment_mention_id_seq'::regclass);


--
-- Name: sys_audit_log id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_audit_log ALTER COLUMN id SET DEFAULT nextval('public.sys_audit_log_id_seq'::regclass);


--
-- Name: sys_i18n_text id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_i18n_text ALTER COLUMN id SET DEFAULT nextval('public.sys_i18n_text_id_seq'::regclass);


--
-- Name: sys_permission id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_permission ALTER COLUMN id SET DEFAULT nextval('public.sys_permission_id_seq'::regclass);


--
-- Name: sys_role id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_role ALTER COLUMN id SET DEFAULT nextval('public.sys_role_id_seq'::regclass);


--
-- Name: sys_role_permission id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_role_permission ALTER COLUMN id SET DEFAULT nextval('public.sys_role_permission_id_seq'::regclass);


--
-- Name: sys_tenant id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_tenant ALTER COLUMN id SET DEFAULT nextval('public.sys_tenant_id_seq'::regclass);


--
-- Name: sys_user_locale id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_user_locale ALTER COLUMN id SET DEFAULT nextval('public.sys_user_locale_id_seq'::regclass);


--
-- Name: sys_user_role id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_user_role ALTER COLUMN id SET DEFAULT nextval('public.sys_user_role_id_seq'::regclass);


--
-- Name: sys_user_tenant id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_user_tenant ALTER COLUMN id SET DEFAULT nextval('public.sys_user_tenant_id_seq'::regclass);


--
-- Name: system_dic id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.system_dic ALTER COLUMN id SET DEFAULT nextval('public.system_dic_id_seq'::regclass);


--
-- Name: agent_api_key agent_api_key_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_api_key
    ADD CONSTRAINT agent_api_key_pkey PRIMARY KEY (id);


--
-- Name: agent_background_job agent_background_job_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_background_job
    ADD CONSTRAINT agent_background_job_pkey PRIMARY KEY (id);


--
-- Name: agent_channel_binding agent_channel_binding_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_channel_binding
    ADD CONSTRAINT agent_channel_binding_pkey PRIMARY KEY (id);


--
-- Name: agent_chat_share agent_chat_share_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_chat_share
    ADD CONSTRAINT agent_chat_share_pkey PRIMARY KEY (id);


--
-- Name: agent_compact_record agent_compact_record_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_compact_record
    ADD CONSTRAINT agent_compact_record_pkey PRIMARY KEY (id);


--
-- Name: agent_completions_call agent_completions_call_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_completions_call
    ADD CONSTRAINT agent_completions_call_pkey PRIMARY KEY (id);


--
-- Name: agent_completions agent_completions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_completions
    ADD CONSTRAINT agent_completions_pkey PRIMARY KEY (id);


--
-- Name: agent_completions_prompt agent_completions_prompt_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_completions_prompt
    ADD CONSTRAINT agent_completions_prompt_pkey PRIMARY KEY (id);


--
-- Name: agent_device_browser_bookmark agent_device_browser_bookmark_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_device_browser_bookmark
    ADD CONSTRAINT agent_device_browser_bookmark_pkey PRIMARY KEY (id);


--
-- Name: agent_device_browser_history agent_device_browser_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_device_browser_history
    ADD CONSTRAINT agent_device_browser_history_pkey PRIMARY KEY (id);


--
-- Name: agent_device agent_device_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_device
    ADD CONSTRAINT agent_device_pkey PRIMARY KEY (id);


--
-- Name: agent_document_comment agent_document_comment_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_document_comment
    ADD CONSTRAINT agent_document_comment_pkey PRIMARY KEY (id);


--
-- Name: agent_document_folder agent_document_folder_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_document_folder
    ADD CONSTRAINT agent_document_folder_pkey PRIMARY KEY (id);


--
-- Name: agent_document agent_document_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_document
    ADD CONSTRAINT agent_document_pkey PRIMARY KEY (id);


--
-- Name: agent_entity_binding agent_entity_binding_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_entity_binding
    ADD CONSTRAINT agent_entity_binding_pkey PRIMARY KEY (id);


--
-- Name: agent_event_delivery agent_event_delivery_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_event_delivery
    ADD CONSTRAINT agent_event_delivery_pkey PRIMARY KEY (id);


--
-- Name: agent_event agent_event_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_event
    ADD CONSTRAINT agent_event_pkey PRIMARY KEY (id);


--
-- Name: agent_file_store agent_file_store_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_file_store
    ADD CONSTRAINT agent_file_store_pkey PRIMARY KEY (id);


--
-- Name: agent_identity_provider agent_identity_provider_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_identity_provider
    ADD CONSTRAINT agent_identity_provider_code_key UNIQUE (code);


--
-- Name: agent_identity_provider agent_identity_provider_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_identity_provider
    ADD CONSTRAINT agent_identity_provider_pkey PRIMARY KEY (id);


--
-- Name: agent_input_message agent_input_message_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_input_message
    ADD CONSTRAINT agent_input_message_pkey PRIMARY KEY (id);


--
-- Name: agent_instance_capability agent_instance_capability_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_instance_capability
    ADD CONSTRAINT agent_instance_capability_pkey PRIMARY KEY (id);


--
-- Name: agent_instance agent_instance_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_instance
    ADD CONSTRAINT agent_instance_pkey PRIMARY KEY (id);


--
-- Name: agent_llm_interaction_record agent_llm_interaction_record_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_llm_interaction_record
    ADD CONSTRAINT agent_llm_interaction_record_pkey PRIMARY KEY (id);


--
-- Name: agent_device_connection agent_local_runtime_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_device_connection
    ADD CONSTRAINT agent_local_runtime_pkey PRIMARY KEY (id);


--
-- Name: agent_device_session agent_local_session_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_device_session
    ADD CONSTRAINT agent_local_session_pkey PRIMARY KEY (id);


--
-- Name: agent_device_task_delivery agent_local_task_delivery_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_device_task_delivery
    ADD CONSTRAINT agent_local_task_delivery_pkey PRIMARY KEY (id);


--
-- Name: agent_device_task agent_local_task_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_device_task
    ADD CONSTRAINT agent_local_task_pkey PRIMARY KEY (id);


--
-- Name: agent_device_tool agent_local_tool_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_device_tool
    ADD CONSTRAINT agent_local_tool_pkey PRIMARY KEY (id);


--
-- Name: agent_device_tool_run agent_local_tool_run_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_device_tool_run
    ADD CONSTRAINT agent_local_tool_run_pkey PRIMARY KEY (id);


--
-- Name: agent_memory agent_memory_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_memory
    ADD CONSTRAINT agent_memory_pkey PRIMARY KEY (id);


--
-- Name: agent_message_feedback agent_message_feedback_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_message_feedback
    ADD CONSTRAINT agent_message_feedback_pkey PRIMARY KEY (id);


--
-- Name: agent_model_provider agent_model_provider_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_model_provider
    ADD CONSTRAINT agent_model_provider_pkey PRIMARY KEY (id);


--
-- Name: agent_model_route agent_model_route_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_model_route
    ADD CONSTRAINT agent_model_route_pkey PRIMARY KEY (id);


--
-- Name: agent_outbound_message agent_outbound_message_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_outbound_message
    ADD CONSTRAINT agent_outbound_message_pkey PRIMARY KEY (id);


--
-- Name: agent_pending_clarification agent_pending_clarification_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_pending_clarification
    ADD CONSTRAINT agent_pending_clarification_pkey PRIMARY KEY (id);


--
-- Name: agent_pending_wait agent_pending_wait_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_pending_wait
    ADD CONSTRAINT agent_pending_wait_pkey PRIMARY KEY (id);


--
-- Name: agent_router_fork agent_router_fork_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_router_fork
    ADD CONSTRAINT agent_router_fork_pkey PRIMARY KEY (id);


--
-- Name: agent_run agent_run_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_run
    ADD CONSTRAINT agent_run_pkey PRIMARY KEY (id);


--
-- Name: agent_run_suspension agent_run_suspension_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_run_suspension
    ADD CONSTRAINT agent_run_suspension_pkey PRIMARY KEY (id);


--
-- Name: agent_session_cleanup_run agent_session_cleanup_run_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_session_cleanup_run
    ADD CONSTRAINT agent_session_cleanup_run_pkey PRIMARY KEY (id);


--
-- Name: agent_session_context agent_session_context_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_session_context
    ADD CONSTRAINT agent_session_context_pkey PRIMARY KEY (session_id);


--
-- Name: agent_session_input agent_session_input_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_session_input
    ADD CONSTRAINT agent_session_input_pkey PRIMARY KEY (id);


--
-- Name: agent_session_notification agent_session_notification_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_session_notification
    ADD CONSTRAINT agent_session_notification_pkey PRIMARY KEY (id);


--
-- Name: agent_session agent_session_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_session
    ADD CONSTRAINT agent_session_pkey PRIMARY KEY (id);


--
-- Name: agent_session_todo agent_session_todo_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_session_todo
    ADD CONSTRAINT agent_session_todo_pkey PRIMARY KEY (id);


--
-- Name: agent_sso_identity agent_sso_identity_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_sso_identity
    ADD CONSTRAINT agent_sso_identity_pkey PRIMARY KEY (id);


--
-- Name: agent_sso_identity agent_sso_identity_provider_code_subject_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_sso_identity
    ADD CONSTRAINT agent_sso_identity_provider_code_subject_key UNIQUE (provider_code, subject);


--
-- Name: agent_sub_agent_report agent_sub_agent_report_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_sub_agent_report
    ADD CONSTRAINT agent_sub_agent_report_pkey PRIMARY KEY (id);


--
-- Name: agent_sub_agent_run_message agent_sub_agent_run_message_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_sub_agent_run_message
    ADD CONSTRAINT agent_sub_agent_run_message_pkey PRIMARY KEY (id);


--
-- Name: agent_sub_agent_run agent_sub_agent_run_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_sub_agent_run
    ADD CONSTRAINT agent_sub_agent_run_pkey PRIMARY KEY (id);


--
-- Name: agent_super_agent agent_super_agent_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_super_agent
    ADD CONSTRAINT agent_super_agent_pkey PRIMARY KEY (id);


--
-- Name: agent_system_config agent_system_config_config_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_system_config
    ADD CONSTRAINT agent_system_config_config_key_key UNIQUE (config_key);


--
-- Name: agent_system_config agent_system_config_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_system_config
    ADD CONSTRAINT agent_system_config_pkey PRIMARY KEY (id);


--
-- Name: agent_task_artifact agent_task_artifact_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_task_artifact
    ADD CONSTRAINT agent_task_artifact_pkey PRIMARY KEY (id);


--
-- Name: agent_task_automation_log agent_task_automation_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_task_automation_log
    ADD CONSTRAINT agent_task_automation_log_pkey PRIMARY KEY (id);


--
-- Name: agent_task_automation agent_task_automation_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_task_automation
    ADD CONSTRAINT agent_task_automation_pkey PRIMARY KEY (id);


--
-- Name: agent_task agent_task_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_task
    ADD CONSTRAINT agent_task_pkey PRIMARY KEY (id);


--
-- Name: agent_thread agent_thread_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_thread
    ADD CONSTRAINT agent_thread_pkey PRIMARY KEY (id);


--
-- Name: agent_thread_subscription agent_thread_subscription_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_thread_subscription
    ADD CONSTRAINT agent_thread_subscription_pkey PRIMARY KEY (id);


--
-- Name: agent_timeline agent_timeline_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_timeline
    ADD CONSTRAINT agent_timeline_pkey PRIMARY KEY (id);


--
-- Name: agent_tool_approval_grant agent_tool_approval_grant_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_tool_approval_grant
    ADD CONSTRAINT agent_tool_approval_grant_pkey PRIMARY KEY (id);


--
-- Name: agent_tool_approval agent_tool_approval_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_tool_approval
    ADD CONSTRAINT agent_tool_approval_pkey PRIMARY KEY (id);


--
-- Name: agent_tool_call_record agent_tool_call_record_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_tool_call_record
    ADD CONSTRAINT agent_tool_call_record_pkey PRIMARY KEY (id);


--
-- Name: agent_user_in_loop_record agent_user_in_loop_record_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_user_in_loop_record
    ADD CONSTRAINT agent_user_in_loop_record_pkey PRIMARY KEY (id);


--
-- Name: agent_user agent_user_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_user
    ADD CONSTRAINT agent_user_pkey PRIMARY KEY (id);


--
-- Name: agent_user_preference agent_user_preference_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_user_preference
    ADD CONSTRAINT agent_user_preference_pkey PRIMARY KEY (id);


--
-- Name: agent_user_token agent_user_token_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_user_token
    ADD CONSTRAINT agent_user_token_pkey PRIMARY KEY (id);


--
-- Name: agent_user agent_user_username_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_user
    ADD CONSTRAINT agent_user_username_key UNIQUE (username);


--
-- Name: agent_watchdog_run agent_watchdog_run_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_watchdog_run
    ADD CONSTRAINT agent_watchdog_run_pkey PRIMARY KEY (id);


--
-- Name: agent_work_item agent_work_item_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_work_item
    ADD CONSTRAINT agent_work_item_pkey PRIMARY KEY (id);


--
-- Name: biz_application_grant biz_application_grant_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.biz_application_grant
    ADD CONSTRAINT biz_application_grant_pkey PRIMARY KEY (id);


--
-- Name: biz_application_instance biz_application_instance_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.biz_application_instance
    ADD CONSTRAINT biz_application_instance_pkey PRIMARY KEY (id);


--
-- Name: biz_application_member biz_application_member_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.biz_application_member
    ADD CONSTRAINT biz_application_member_pkey PRIMARY KEY (id);


--
-- Name: biz_application biz_application_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.biz_application
    ADD CONSTRAINT biz_application_pkey PRIMARY KEY (id);


--
-- Name: biz_application_run biz_application_run_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.biz_application_run
    ADD CONSTRAINT biz_application_run_pkey PRIMARY KEY (id);


--
-- Name: biz_application_scene biz_application_scene_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.biz_application_scene
    ADD CONSTRAINT biz_application_scene_pkey PRIMARY KEY (id);


--
-- Name: capability_cli_follow capability_cli_follow_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.capability_cli_follow
    ADD CONSTRAINT capability_cli_follow_pkey PRIMARY KEY (id);


--
-- Name: capability_cli_hub capability_cli_hub_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.capability_cli_hub
    ADD CONSTRAINT capability_cli_hub_pkey PRIMARY KEY (id);


--
-- Name: capability_cli capability_cli_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.capability_cli
    ADD CONSTRAINT capability_cli_pkey PRIMARY KEY (id);


--
-- Name: capability_mcp_follow capability_mcp_follow_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.capability_mcp_follow
    ADD CONSTRAINT capability_mcp_follow_pkey PRIMARY KEY (id);


--
-- Name: capability_mcp_hub capability_mcp_hub_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.capability_mcp_hub
    ADD CONSTRAINT capability_mcp_hub_pkey PRIMARY KEY (id);


--
-- Name: capability_mcp capability_mcp_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.capability_mcp
    ADD CONSTRAINT capability_mcp_pkey PRIMARY KEY (id);


--
-- Name: capability_skill_follow capability_skill_follow_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.capability_skill_follow
    ADD CONSTRAINT capability_skill_follow_pkey PRIMARY KEY (id);


--
-- Name: capability_skill_hub capability_skill_hub_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.capability_skill_hub
    ADD CONSTRAINT capability_skill_hub_pkey PRIMARY KEY (id);


--
-- Name: capability_skill capability_skill_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.capability_skill
    ADD CONSTRAINT capability_skill_pkey PRIMARY KEY (id);


--
-- Name: capability_skill_sync_run capability_skill_sync_run_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.capability_skill_sync_run
    ADD CONSTRAINT capability_skill_sync_run_pkey PRIMARY KEY (id);


--
-- Name: im_conversation im_conversation_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.im_conversation
    ADD CONSTRAINT im_conversation_pkey PRIMARY KEY (id);


--
-- Name: im_conversation_setting im_conversation_setting_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.im_conversation_setting
    ADD CONSTRAINT im_conversation_setting_pkey PRIMARY KEY (id);


--
-- Name: im_message im_message_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.im_message
    ADD CONSTRAINT im_message_pkey PRIMARY KEY (id);


--
-- Name: im_notification im_notification_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.im_notification
    ADD CONSTRAINT im_notification_pkey PRIMARY KEY (id);


--
-- Name: im_participant im_participant_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.im_participant
    ADD CONSTRAINT im_participant_pkey PRIMARY KEY (id);


--
-- Name: im_read_cursor im_read_cursor_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.im_read_cursor
    ADD CONSTRAINT im_read_cursor_pkey PRIMARY KEY (id);


--
-- Name: pm_project_analysis_batch pm_project_analysis_batch_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_project_analysis_batch
    ADD CONSTRAINT pm_project_analysis_batch_pkey PRIMARY KEY (id);


--
-- Name: pm_project_assistant_config pm_project_assistant_config_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_project_assistant_config
    ADD CONSTRAINT pm_project_assistant_config_pkey PRIMARY KEY (id);


--
-- Name: pm_project_assistant_session pm_project_assistant_session_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_project_assistant_session
    ADD CONSTRAINT pm_project_assistant_session_pkey PRIMARY KEY (id);


--
-- Name: pm_project_context_event pm_project_context_event_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_project_context_event
    ADD CONSTRAINT pm_project_context_event_pkey PRIMARY KEY (id);


--
-- Name: pm_project_member pm_project_member_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_project_member
    ADD CONSTRAINT pm_project_member_pkey PRIMARY KEY (id);


--
-- Name: pm_project pm_project_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_project
    ADD CONSTRAINT pm_project_pkey PRIMARY KEY (id);


--
-- Name: pm_requirement_activity pm_requirement_activity_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_requirement_activity
    ADD CONSTRAINT pm_requirement_activity_pkey PRIMARY KEY (id);


--
-- Name: pm_requirement_comment_mention pm_requirement_comment_mention_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_requirement_comment_mention
    ADD CONSTRAINT pm_requirement_comment_mention_pkey PRIMARY KEY (id);


--
-- Name: pm_requirement_comment pm_requirement_comment_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_requirement_comment
    ADD CONSTRAINT pm_requirement_comment_pkey PRIMARY KEY (id);


--
-- Name: pm_requirement pm_requirement_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_requirement
    ADD CONSTRAINT pm_requirement_pkey PRIMARY KEY (id);


--
-- Name: sys_audit_log sys_audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_audit_log
    ADD CONSTRAINT sys_audit_log_pkey PRIMARY KEY (id);


--
-- Name: sys_i18n_text sys_i18n_text_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_i18n_text
    ADD CONSTRAINT sys_i18n_text_pkey PRIMARY KEY (id);


--
-- Name: sys_permission sys_permission_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_permission
    ADD CONSTRAINT sys_permission_code_key UNIQUE (code);


--
-- Name: sys_permission sys_permission_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_permission
    ADD CONSTRAINT sys_permission_pkey PRIMARY KEY (id);


--
-- Name: sys_role_permission sys_role_permission_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_role_permission
    ADD CONSTRAINT sys_role_permission_pkey PRIMARY KEY (id);


--
-- Name: sys_role_permission sys_role_permission_role_id_permission_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_role_permission
    ADD CONSTRAINT sys_role_permission_role_id_permission_id_key UNIQUE (role_id, permission_id);


--
-- Name: sys_role sys_role_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_role
    ADD CONSTRAINT sys_role_pkey PRIMARY KEY (id);


--
-- Name: sys_tenant sys_tenant_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_tenant
    ADD CONSTRAINT sys_tenant_pkey PRIMARY KEY (id);


--
-- Name: sys_user_locale sys_user_locale_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_user_locale
    ADD CONSTRAINT sys_user_locale_pkey PRIMARY KEY (id);


--
-- Name: sys_user_role sys_user_role_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_user_role
    ADD CONSTRAINT sys_user_role_pkey PRIMARY KEY (id);


--
-- Name: sys_user_tenant sys_user_tenant_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_user_tenant
    ADD CONSTRAINT sys_user_tenant_pkey PRIMARY KEY (id);


--
-- Name: system_dic system_dic_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.system_dic
    ADD CONSTRAINT system_dic_pkey PRIMARY KEY (id);


--
-- Name: agent_document uk_document_share_token; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_document
    ADD CONSTRAINT uk_document_share_token UNIQUE (share_token);


--
-- Name: agent_file_store uk_file_biz; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_file_store
    ADD CONSTRAINT uk_file_biz UNIQUE (biz_key, file_key);


--
-- Name: idx_agent_document_scope_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_agent_document_scope_tenant ON public.agent_document USING btree (owner_scope, tenant_id);


--
-- Name: idx_agent_entity_binding_agent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_agent_entity_binding_agent ON public.agent_entity_binding USING btree (super_agent_id, status) WHERE (delete_flag = false);


--
-- Name: idx_agent_entity_binding_entity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_agent_entity_binding_entity ON public.agent_entity_binding USING btree (entity_type, entity_id, status) WHERE (delete_flag = false);


--
-- Name: idx_agent_local_task_business; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_agent_local_task_business ON public.agent_device_task USING btree (business_type, business_id) WHERE ((delete_flag = false) AND (business_type IS NOT NULL));


--
-- Name: idx_agent_local_tool_run_job; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_agent_local_tool_run_job ON public.agent_device_tool_run USING btree (job_id) WHERE ((delete_flag = false) AND (job_id IS NOT NULL));


--
-- Name: idx_agent_local_tool_run_session; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_agent_local_tool_run_session ON public.agent_device_tool_run USING btree (session_id, created_at DESC) WHERE (delete_flag = false);


--
-- Name: idx_agent_local_tool_run_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_agent_local_tool_run_status ON public.agent_device_tool_run USING btree (status, updated_at) WHERE (delete_flag = false);


--
-- Name: idx_agent_local_tool_runtime; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_agent_local_tool_runtime ON public.agent_device_tool USING btree (connection_id, enabled) WHERE (delete_flag = false);


--
-- Name: idx_agent_router_fork_merge; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_agent_router_fork_merge ON public.agent_router_fork USING btree (parent_session_id, state, seq_from);


--
-- Name: idx_agent_router_fork_running; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_agent_router_fork_running ON public.agent_router_fork USING btree (state, created_at);


--
-- Name: idx_agent_session_parent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_agent_session_parent ON public.agent_session USING btree (parent_session_id);


--
-- Name: idx_agent_super_agent_public; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_agent_super_agent_public ON public.agent_super_agent USING btree (tenant_id, public_visible, status) WHERE (delete_flag = false);


--
-- Name: idx_agent_work_item_entity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_agent_work_item_entity ON public.agent_work_item USING btree (entity_type, entity_id, status) WHERE (delete_flag = false);


--
-- Name: idx_apikey_provider; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_apikey_provider ON public.agent_api_key USING btree (provider_id);


--
-- Name: idx_apikey_scope_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_apikey_scope_tenant ON public.agent_api_key USING btree (owner_scope, tenant_id);


--
-- Name: idx_apikey_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_apikey_tenant ON public.agent_api_key USING btree (tenant_id);


--
-- Name: idx_audit_log_action; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_log_action ON public.sys_audit_log USING btree (action);


--
-- Name: idx_audit_log_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_log_created ON public.sys_audit_log USING btree (created_at);


--
-- Name: idx_audit_log_resource; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_log_resource ON public.sys_audit_log USING btree (resource_type, resource_id);


--
-- Name: idx_audit_log_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_log_tenant ON public.sys_audit_log USING btree (tenant_id);


--
-- Name: idx_audit_log_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_log_user_id ON public.sys_audit_log USING btree (user_id);


--
-- Name: idx_background_job_owner; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_background_job_owner ON public.agent_background_job USING btree (owner_instance, status) WHERE (delete_flag = false);


--
-- Name: idx_background_job_run; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_background_job_run ON public.agent_background_job USING btree (run_id) WHERE (delete_flag = false);


--
-- Name: idx_background_job_run_call; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_background_job_run_call ON public.agent_background_job USING btree (run_id, call_id) WHERE (delete_flag = false);


--
-- Name: idx_background_job_session_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_background_job_session_status ON public.agent_background_job USING btree (session_id, status) WHERE (delete_flag = false);


--
-- Name: idx_background_job_status_deadline; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_background_job_status_deadline ON public.agent_background_job USING btree (status, deadline_at) WHERE (delete_flag = false);


--
-- Name: idx_biz_application_instance_instance; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_biz_application_instance_instance ON public.biz_application_instance USING btree (tenant_id, instance_id) WHERE (delete_flag = false);


--
-- Name: idx_biz_application_member_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_biz_application_member_user ON public.biz_application_member USING btree (user_id, application_id) WHERE (delete_flag = false);


--
-- Name: idx_biz_application_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_biz_application_name_key ON public.biz_application USING btree (name_key) WHERE ((delete_flag = false) AND (name_key IS NOT NULL));


--
-- Name: idx_biz_application_owner; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_biz_application_owner ON public.biz_application USING btree (tenant_id, owner_user_id, status) WHERE (delete_flag = false);


--
-- Name: idx_biz_application_run_app; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_biz_application_run_app ON public.biz_application_run USING btree (application_id, created_at DESC) WHERE (delete_flag = false);


--
-- Name: idx_biz_application_run_scene; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_biz_application_run_scene ON public.biz_application_run USING btree (scene_id, created_at DESC) WHERE (delete_flag = false);


--
-- Name: idx_biz_application_run_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_biz_application_run_status ON public.biz_application_run USING btree (status, created_at) WHERE (delete_flag = false);


--
-- Name: idx_biz_application_run_work_item; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_biz_application_run_work_item ON public.biz_application_run USING btree (work_item_id) WHERE (delete_flag = false);


--
-- Name: idx_biz_application_scene_app; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_biz_application_scene_app ON public.biz_application_scene USING btree (application_id, sort_order) WHERE (delete_flag = false);


--
-- Name: idx_biz_application_scene_manage; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_biz_application_scene_manage ON public.biz_application_scene USING btree (tenant_id, status, scene_type) WHERE (delete_flag = false);


--
-- Name: idx_biz_application_scene_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_biz_application_scene_name_key ON public.biz_application_scene USING btree (name_key) WHERE ((delete_flag = false) AND (name_key IS NOT NULL));


--
-- Name: idx_biz_application_scope_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_biz_application_scope_tenant ON public.biz_application USING btree (owner_scope, tenant_id, status) WHERE (delete_flag = false);


--
-- Name: idx_biz_application_tenant_scope_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_biz_application_tenant_scope_status ON public.biz_application USING btree (tenant_id, owner_scope, status) WHERE (delete_flag = false);


--
-- Name: idx_biz_application_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_biz_application_type ON public.biz_application USING btree (tenant_id, app_type, sort_order) WHERE (delete_flag = false);


--
-- Name: idx_capability_mcp_key; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_capability_mcp_key ON public.capability_mcp USING btree (tenant_id, capability_key) WHERE ((delete_flag = 0) AND (capability_key IS NOT NULL));


--
-- Name: idx_channel_binding_agent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_channel_binding_agent ON public.agent_channel_binding USING btree (super_agent_id, status) WHERE (delete_flag = false);


--
-- Name: idx_clarification_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_clarification_id ON public.agent_pending_clarification USING btree (clarification_id);


--
-- Name: idx_clarification_message; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_clarification_message ON public.agent_pending_clarification USING btree (message_id);


--
-- Name: idx_clarification_run; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_clarification_run ON public.agent_pending_clarification USING btree (run_id);


--
-- Name: idx_clarification_session; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_clarification_session ON public.agent_pending_clarification USING btree (session_id);


--
-- Name: idx_clarification_target; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_clarification_target ON public.agent_pending_clarification USING btree (target_user_id, expires_at) WHERE (delete_flag = 0);


--
-- Name: idx_clarification_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_clarification_tenant ON public.agent_pending_clarification USING btree (tenant_id);


--
-- Name: idx_cleanup_run_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cleanup_run_created ON public.agent_session_cleanup_run USING btree (created_at);


--
-- Name: idx_cleanup_run_started; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cleanup_run_started ON public.agent_session_cleanup_run USING btree (started_at DESC);


--
-- Name: idx_cli_auto_update; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cli_auto_update ON public.capability_cli USING btree (auto_update, hub_cli_id);


--
-- Name: idx_cli_follow_hub; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cli_follow_hub ON public.capability_cli_follow USING btree (hub_cli_id);


--
-- Name: idx_cli_hub_ref; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cli_hub_ref ON public.capability_cli USING btree (hub_cli_id);


--
-- Name: idx_cli_hub_source_cli; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cli_hub_source_cli ON public.capability_cli_hub USING btree (source_cli_id);


--
-- Name: idx_cli_hub_tenant_scope; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cli_hub_tenant_scope ON public.capability_cli_hub USING btree (tenant_id, scope_kind, status);


--
-- Name: idx_cli_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cli_name ON public.capability_cli USING btree (name);


--
-- Name: idx_cli_owner; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cli_owner ON public.capability_cli USING btree (tenant_id, created_by, delete_flag);


--
-- Name: idx_cli_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cli_tenant ON public.capability_cli USING btree (tenant_id);


--
-- Name: idx_compact_run_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_compact_run_status ON public.agent_compact_record USING btree (run_id, status, id DESC);


--
-- Name: idx_compact_session; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_compact_session ON public.agent_compact_record USING btree (session_id);


--
-- Name: idx_compact_status_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_compact_status_created_at ON public.agent_compact_record USING btree (status, created_at);


--
-- Name: idx_completions_call_caller_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_completions_call_caller_tenant ON public.agent_completions_call USING btree (caller_tenant_id);


--
-- Name: idx_completions_call_completions; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_completions_call_completions ON public.agent_completions_call USING btree (completions_id);


--
-- Name: idx_completions_call_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_completions_call_created ON public.agent_completions_call USING btree (created_at);


--
-- Name: idx_completions_scope_business; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_completions_scope_business ON public.agent_completions USING btree (tenant_id, owner_scope, business_type, status);


--
-- Name: idx_delivery_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_delivery_created ON public.agent_event_delivery USING btree (created_at) WHERE (delete_flag = false);


--
-- Name: idx_delivery_pending; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_delivery_pending ON public.agent_event_delivery USING btree (status, next_retry_at) WHERE (delete_flag = false);


--
-- Name: idx_delivery_router_run; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_delivery_router_run ON public.agent_event_delivery USING btree (router_run_id) WHERE (delete_flag = false);


--
-- Name: idx_delivery_status_claimed; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_delivery_status_claimed ON public.agent_event_delivery USING btree (status, claimed_at) WHERE (delete_flag = false);


--
-- Name: idx_device_browser_bookmark_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_device_browser_bookmark_user ON public.agent_device_browser_bookmark USING btree (owner_user_id, folder, sort_order) WHERE (delete_flag = false);


--
-- Name: idx_device_browser_history_user_device; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_device_browser_history_user_device ON public.agent_device_browser_history USING btree (owner_user_id, device_id, visited_at DESC) WHERE (delete_flag = false);


--
-- Name: idx_device_browser_history_user_time; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_device_browser_history_user_time ON public.agent_device_browser_history USING btree (owner_user_id, visited_at DESC) WHERE (delete_flag = false);


--
-- Name: idx_device_connection_owner; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_device_connection_owner ON public.agent_device_connection USING btree (owner_user_id, status, last_seen_at);


--
-- Name: idx_device_task_connection_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_device_task_connection_status ON public.agent_device_task USING btree (connection_id, status);


--
-- Name: idx_device_task_device_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_device_task_device_status ON public.agent_device_task USING btree (device_id, status);


--
-- Name: idx_doc_comment_document; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_doc_comment_document ON public.agent_document_comment USING btree (document_id, status, created_at) WHERE (delete_flag = false);


--
-- Name: idx_doc_comment_parent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_doc_comment_parent ON public.agent_document_comment USING btree (parent_id) WHERE (delete_flag = false);


--
-- Name: idx_doc_folder; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_doc_folder ON public.agent_document USING btree (tenant_id, created_by, folder_id, updated_at DESC);


--
-- Name: idx_doc_folder_owner; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_doc_folder_owner ON public.agent_document_folder USING btree (tenant_id, owner_user_id, parent_id) WHERE (delete_flag = false);


--
-- Name: idx_doc_instance; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_doc_instance ON public.agent_document USING btree (instance_id);


--
-- Name: idx_doc_session; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_doc_session ON public.agent_document USING btree (session_id);


--
-- Name: idx_doc_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_doc_tenant ON public.agent_document USING btree (tenant_id);


--
-- Name: idx_event_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_event_created ON public.agent_event USING btree (created_at) WHERE (delete_flag = false);


--
-- Name: idx_event_delivery_agent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_event_delivery_agent ON public.agent_event_delivery USING btree (super_agent_id, delivered_at) WHERE (delete_flag = false);


--
-- Name: idx_event_delivery_task; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_event_delivery_task ON public.agent_event_delivery USING btree (target_task_id) WHERE (target_task_id IS NOT NULL);


--
-- Name: idx_event_group_pending; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_event_group_pending ON public.agent_event USING btree (group_processed_at) WHERE ((delete_flag = false) AND (group_processed_at IS NULL));


--
-- Name: idx_event_retry; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_event_retry ON public.agent_event USING btree (next_retry_at) WHERE ((delete_flag = false) AND (group_processed_at IS NULL));


--
-- Name: idx_event_thread_seq; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_event_thread_seq ON public.agent_event USING btree (thread_id, seq) WHERE (delete_flag = false);


--
-- Name: idx_file_store_biz; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_file_store_biz ON public.agent_file_store USING btree (biz_key, file_key);


--
-- Name: idx_file_store_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_file_store_created ON public.agent_file_store USING btree (biz_key, created_at);


--
-- Name: idx_hitl_session; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_hitl_session ON public.agent_user_in_loop_record USING btree (session_id);


--
-- Name: idx_hitl_step; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_hitl_step ON public.agent_user_in_loop_record USING btree (step_id);


--
-- Name: idx_identity_provider_code; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_identity_provider_code ON public.agent_identity_provider USING btree (code);


--
-- Name: idx_identity_provider_default_org; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_identity_provider_default_org ON public.agent_identity_provider USING btree (default_org_id);


--
-- Name: idx_identity_provider_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_identity_provider_tenant ON public.agent_identity_provider USING btree (tenant_id);


--
-- Name: idx_im_conversation_biz_lookup; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_im_conversation_biz_lookup ON public.im_conversation USING btree (biz_type, biz_id, biz_purpose) WHERE ((delete_flag = false) AND (biz_type IS NOT NULL));


--
-- Name: idx_im_conversation_owner; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_im_conversation_owner ON public.im_conversation USING btree (owner_user_id, last_message_at) WHERE (delete_flag = false);


--
-- Name: idx_im_conversation_setting_hidden; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_im_conversation_setting_hidden ON public.im_conversation_setting USING btree (user_id, hidden) WHERE (delete_flag = false);


--
-- Name: idx_im_conversation_setting_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_im_conversation_setting_user ON public.im_conversation_setting USING btree (user_id, pinned) WHERE (delete_flag = false);


--
-- Name: idx_im_conversation_thread; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_im_conversation_thread ON public.im_conversation USING btree (thread_id) WHERE (delete_flag = false);


--
-- Name: idx_im_message_page; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_im_message_page ON public.im_message USING btree (conversation_id, seq) WHERE (delete_flag = false);


--
-- Name: idx_im_notification_source; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_im_notification_source ON public.im_notification USING btree (source_type, source_id) WHERE (delete_flag = false);


--
-- Name: idx_im_notification_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_im_notification_user ON public.im_notification USING btree (user_id, read_flag, created_at DESC) WHERE (delete_flag = false);


--
-- Name: idx_im_participant_lookup; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_im_participant_lookup ON public.im_participant USING btree (participant_type, participant_id) WHERE (delete_flag = false);


--
-- Name: idx_input_message_consumed_run; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_input_message_consumed_run ON public.agent_input_message USING btree (consumed_run_id) WHERE (delete_flag = false);


--
-- Name: idx_input_message_session_status_seq; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_input_message_session_status_seq ON public.agent_input_message USING btree (session_id, status, enqueued_seq) WHERE (delete_flag = false);


--
-- Name: idx_input_message_status_claim; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_input_message_status_claim ON public.agent_input_message USING btree (status, claim_expires_at) WHERE (delete_flag = false);


--
-- Name: idx_input_message_timeline; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_input_message_timeline ON public.agent_input_message USING btree (session_id, timeline_seq) WHERE (delete_flag = false);


--
-- Name: idx_instance_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_instance_created ON public.agent_instance USING btree (created_at);


--
-- Name: idx_instance_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_instance_name ON public.agent_instance USING btree (name);


--
-- Name: idx_instance_role; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_instance_role ON public.agent_instance USING btree (instance_role) WHERE (delete_flag = 0);


--
-- Name: idx_instance_scope_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_instance_scope_tenant ON public.agent_instance USING btree (owner_scope, tenant_id);


--
-- Name: idx_instance_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_instance_tenant ON public.agent_instance USING btree (tenant_id);


--
-- Name: idx_instance_tenant_creator_role_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_instance_tenant_creator_role_status ON public.agent_instance USING btree (tenant_id, created_by, instance_role, status);


--
-- Name: idx_instance_tenant_scope_role_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_instance_tenant_scope_role_status ON public.agent_instance USING btree (tenant_id, owner_scope, instance_role, status);


--
-- Name: idx_instcap_instance; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_instcap_instance ON public.agent_instance_capability USING btree (instance_id);


--
-- Name: idx_instcap_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_instcap_tenant ON public.agent_instance_capability USING btree (tenant_id);


--
-- Name: idx_llm_interaction_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_llm_interaction_created ON public.agent_llm_interaction_record USING btree (created_at);


--
-- Name: idx_llm_interaction_run; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_llm_interaction_run ON public.agent_llm_interaction_record USING btree (run_id);


--
-- Name: idx_llm_interaction_run_turn; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_llm_interaction_run_turn ON public.agent_llm_interaction_record USING btree (run_id, turn_no, attempt_no) WHERE (delete_flag = 0);


--
-- Name: idx_llm_interaction_session; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_llm_interaction_session ON public.agent_llm_interaction_record USING btree (session_id);


--
-- Name: idx_llm_interaction_subrun; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_llm_interaction_subrun ON public.agent_llm_interaction_record USING btree (sub_agent_run_id);


--
-- Name: idx_llm_record_super_agent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_llm_record_super_agent ON public.agent_llm_interaction_record USING btree (super_agent_id, created_at) WHERE (delete_flag = 0);


--
-- Name: idx_llm_run_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_llm_run_created ON public.agent_llm_interaction_record USING btree (run_id, delete_flag, created_at);


--
-- Name: idx_local_runtime_owner; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_local_runtime_owner ON public.agent_device_connection USING btree (tenant_id, owner_user_id, status) WHERE (delete_flag = false);


--
-- Name: idx_local_task_pick; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_local_task_pick ON public.agent_device_task USING btree (connection_id, status, created_at) WHERE (delete_flag = false);


--
-- Name: idx_local_task_thread; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_local_task_thread ON public.agent_device_task USING btree (super_agent_id, thread_id, created_at) WHERE (delete_flag = false);


--
-- Name: idx_mcp_follow_hub; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mcp_follow_hub ON public.capability_mcp_follow USING btree (hub_mcp_id);


--
-- Name: idx_mcp_hub_ref; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mcp_hub_ref ON public.capability_mcp USING btree (hub_mcp_id);


--
-- Name: idx_mcp_hub_scope_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mcp_hub_scope_tenant ON public.capability_mcp_hub USING btree (scope_kind, tenant_id, status);


--
-- Name: idx_mcp_hub_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mcp_hub_tenant ON public.capability_mcp_hub USING btree (tenant_id, status);


--
-- Name: idx_mcp_hub_tenant_scope; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mcp_hub_tenant_scope ON public.capability_mcp_hub USING btree (tenant_id, scope_kind, status);


--
-- Name: idx_mcp_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mcp_name ON public.capability_mcp USING btree (name);


--
-- Name: idx_mcp_owner; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mcp_owner ON public.capability_mcp USING btree (tenant_id, created_by, delete_flag);


--
-- Name: idx_mcp_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mcp_tenant ON public.capability_mcp USING btree (tenant_id);


--
-- Name: idx_mem_session; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mem_session ON public.agent_memory USING btree (session_id);


--
-- Name: idx_mem_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mem_tenant ON public.agent_memory USING btree (tenant_id);


--
-- Name: idx_mem_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mem_type ON public.agent_memory USING btree (type);


--
-- Name: idx_outbound_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_outbound_created ON public.agent_outbound_message USING btree (created_at) WHERE (delete_flag = false);


--
-- Name: idx_outbound_pending; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_outbound_pending ON public.agent_outbound_message USING btree (status, next_retry_at) WHERE (delete_flag = false);


--
-- Name: idx_outbound_sending_lease; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_outbound_sending_lease ON public.agent_outbound_message USING btree (status, lease_until) WHERE (delete_flag = false);


--
-- Name: idx_outbound_status_updated; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_outbound_status_updated ON public.agent_outbound_message USING btree (status, updated_at) WHERE (delete_flag = false);


--
-- Name: idx_pending_wait_kind; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pending_wait_kind ON public.agent_pending_wait USING btree (kind, status, wake_at) WHERE (delete_flag = 0);


--
-- Name: idx_pending_wait_run; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pending_wait_run ON public.agent_pending_wait USING btree (run_id);


--
-- Name: idx_pending_wait_run_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pending_wait_run_status ON public.agent_pending_wait USING btree (run_id, status);


--
-- Name: idx_pending_wait_sess; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pending_wait_sess ON public.agent_pending_wait USING btree (session_id);


--
-- Name: idx_pending_wait_status_ready; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pending_wait_status_ready ON public.agent_pending_wait USING btree (status, ready_at, id) WHERE (delete_flag = 0);


--
-- Name: idx_pending_wait_suspension_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pending_wait_suspension_status ON public.agent_pending_wait USING btree (suspension_id, status, id) WHERE (delete_flag = 0);


--
-- Name: idx_pending_wait_wake; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pending_wait_wake ON public.agent_pending_wait USING btree (status, wake_at);


--
-- Name: idx_pm_project_analysis_batch_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pm_project_analysis_batch_project ON public.pm_project_analysis_batch USING btree (project_id, status, id) WHERE (delete_flag = false);


--
-- Name: idx_pm_project_assistant_session_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pm_project_assistant_session_project ON public.pm_project_assistant_session USING btree (project_id, session_role) WHERE (delete_flag = false);


--
-- Name: idx_pm_project_context_analysis; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pm_project_context_analysis ON public.pm_project_context_event USING btree (project_id, analysis_status, id) WHERE (delete_flag = false);


--
-- Name: idx_pm_project_context_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pm_project_context_project ON public.pm_project_context_event USING btree (project_id, created_at DESC) WHERE (delete_flag = false);


--
-- Name: idx_pm_project_context_requirement; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pm_project_context_requirement ON public.pm_project_context_event USING btree (requirement_id, created_at DESC) WHERE ((delete_flag = false) AND (requirement_id IS NOT NULL));


--
-- Name: idx_pm_project_member_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pm_project_member_user ON public.pm_project_member USING btree (user_id, project_id) WHERE (delete_flag = false);


--
-- Name: idx_pm_project_owner; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pm_project_owner ON public.pm_project USING btree (tenant_id, owner_user_id, status) WHERE (delete_flag = false);


--
-- Name: idx_pm_project_scope_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pm_project_scope_tenant ON public.pm_project USING btree (owner_scope, tenant_id, status) WHERE (delete_flag = false);


--
-- Name: idx_pm_project_visibility; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pm_project_visibility ON public.pm_project USING btree (tenant_id, visibility, status) WHERE (delete_flag = false);


--
-- Name: idx_pm_requirement_activity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pm_requirement_activity ON public.pm_requirement_activity USING btree (requirement_id, created_at DESC) WHERE (delete_flag = false);


--
-- Name: idx_pm_requirement_assignee; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pm_requirement_assignee ON public.pm_requirement USING btree (assignee_user_id, status) WHERE (delete_flag = false);


--
-- Name: idx_pm_requirement_comment_mention_retry; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pm_requirement_comment_mention_retry ON public.pm_requirement_comment_mention USING btree (status, next_retry_at, id) WHERE (delete_flag = false);


--
-- Name: idx_pm_requirement_comment_mention_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pm_requirement_comment_mention_status ON public.pm_requirement_comment_mention USING btree (status, id) WHERE (delete_flag = false);


--
-- Name: idx_pm_requirement_comment_parent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pm_requirement_comment_parent ON public.pm_requirement_comment USING btree (parent_comment_id, created_at) WHERE ((delete_flag = false) AND (parent_comment_id IS NOT NULL));


--
-- Name: idx_pm_requirement_comment_requirement; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pm_requirement_comment_requirement ON public.pm_requirement_comment USING btree (requirement_id, created_at) WHERE (delete_flag = false);


--
-- Name: idx_pm_requirement_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pm_requirement_project ON public.pm_requirement USING btree (project_id, status, priority) WHERE (delete_flag = false);


--
-- Name: idx_pm_requirement_updated; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pm_requirement_updated ON public.pm_requirement USING btree (project_id, updated_at DESC) WHERE (delete_flag = false);


--
-- Name: idx_provider_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_provider_name ON public.agent_model_provider USING btree (name);


--
-- Name: idx_provider_scope_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_provider_scope_tenant ON public.agent_model_provider USING btree (owner_scope, tenant_id);


--
-- Name: idx_provider_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_provider_tenant ON public.agent_model_provider USING btree (tenant_id);


--
-- Name: idx_provider_tenant_scope_creator; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_provider_tenant_scope_creator ON public.agent_model_provider USING btree (tenant_id, owner_scope, created_by);


--
-- Name: idx_route_model; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_route_model ON public.agent_model_route USING btree (model_name);


--
-- Name: idx_route_provider; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_route_provider ON public.agent_model_route USING btree (provider_id);


--
-- Name: idx_route_scope_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_route_scope_tenant ON public.agent_model_route USING btree (owner_scope, tenant_id);


--
-- Name: idx_route_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_route_tenant ON public.agent_model_route USING btree (tenant_id);


--
-- Name: idx_route_tenant_scope_creator; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_route_tenant_scope_creator ON public.agent_model_route USING btree (tenant_id, owner_scope, created_by);


--
-- Name: idx_run_prompt_source; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_run_prompt_source ON public.agent_run USING btree (prompt_source) WHERE (delete_flag = 0);


--
-- Name: idx_run_session; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_run_session ON public.agent_run USING btree (session_id);


--
-- Name: idx_run_status_updated_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_run_status_updated_at ON public.agent_run USING btree (status, updated_at, id);


--
-- Name: idx_run_suspension_run; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_run_suspension_run ON public.agent_run_suspension USING btree (run_id, id DESC) WHERE (delete_flag = false);


--
-- Name: idx_run_suspension_state; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_run_suspension_state ON public.agent_run_suspension USING btree (state, lease_until, id) WHERE (delete_flag = false);


--
-- Name: idx_run_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_run_tenant ON public.agent_run USING btree (tenant_id);


--
-- Name: idx_run_thread; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_run_thread ON public.agent_run USING btree (thread_id) WHERE (delete_flag = 0);


--
-- Name: idx_run_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_run_type ON public.agent_run USING btree (type);


--
-- Name: idx_session_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_session_created ON public.agent_session USING btree (delete_flag, created_at);


--
-- Name: idx_session_device_connection; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_session_device_connection ON public.agent_session USING btree (device_connection_id) WHERE (device_connection_id IS NOT NULL);


--
-- Name: idx_session_group_router_thread; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_session_group_router_thread ON public.agent_session USING btree (thread_id, tenant_id, session_type, status) WHERE ((delete_flag = 0) AND ((session_type)::text = 'GROUP_ROUTER'::text));


--
-- Name: idx_session_input_run; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_session_input_run ON public.agent_session_input USING btree (run_id) WHERE (delete_flag = false);


--
-- Name: idx_session_input_thread; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_session_input_thread ON public.agent_session_input USING btree (thread_id, status) WHERE (delete_flag = false);


--
-- Name: idx_session_instance; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_session_instance ON public.agent_session USING btree (agent_instance_id);


--
-- Name: idx_session_notification_session_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_session_notification_session_status ON public.agent_session_notification USING btree (session_id, status) WHERE (delete_flag = false);


--
-- Name: idx_session_project_router; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_session_project_router ON public.agent_session USING btree (thread_id, created_by, session_type, status) WHERE ((delete_flag = 0) AND ((session_type)::text = 'PROJECT_ROUTER'::text));


--
-- Name: idx_session_router_thread; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_session_router_thread ON public.agent_session USING btree (super_agent_id, thread_id, session_type, status) WHERE ((delete_flag = 0) AND ((session_type)::text = 'ROUTER'::text));


--
-- Name: idx_session_super_agent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_session_super_agent ON public.agent_session USING btree (super_agent_id, session_type, status) WHERE (delete_flag = 0);


--
-- Name: idx_session_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_session_tenant ON public.agent_session USING btree (tenant_id);


--
-- Name: idx_session_thread; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_session_thread ON public.agent_session USING btree (thread_id) WHERE (delete_flag = 0);


--
-- Name: idx_session_work_item; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_session_work_item ON public.agent_session USING btree (work_item_id) WHERE (delete_flag = 0);


--
-- Name: idx_skill_auto_update; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_skill_auto_update ON public.capability_skill USING btree (auto_update, origin_skill_id);


--
-- Name: idx_skill_follow_hub; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_skill_follow_hub ON public.capability_skill_follow USING btree (hub_skill_id);


--
-- Name: idx_skill_hub_ref; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_skill_hub_ref ON public.capability_skill USING btree (hub_skill_id);


--
-- Name: idx_skill_hub_scope_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_skill_hub_scope_tenant ON public.capability_skill_hub USING btree (scope_kind, tenant_id);


--
-- Name: idx_skill_hub_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_skill_hub_tenant ON public.capability_skill_hub USING btree (tenant_id);


--
-- Name: idx_skill_hub_tenant_scope; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_skill_hub_tenant_scope ON public.capability_skill_hub USING btree (tenant_id, scope_kind);


--
-- Name: idx_skill_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_skill_name ON public.capability_skill USING btree (name);


--
-- Name: idx_skill_origin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_skill_origin ON public.capability_skill USING btree (origin_skill_id);


--
-- Name: idx_skill_owner; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_skill_owner ON public.capability_skill USING btree (tenant_id, created_by, delete_flag);


--
-- Name: idx_skill_sync_run_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_skill_sync_run_created ON public.capability_skill_sync_run USING btree (created_at);


--
-- Name: idx_skill_sync_run_started; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_skill_sync_run_started ON public.capability_skill_sync_run USING btree (started_at DESC);


--
-- Name: idx_skill_synced_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_skill_synced_at ON public.capability_skill USING btree (synced_at);


--
-- Name: idx_skill_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_skill_tenant ON public.capability_skill USING btree (tenant_id);


--
-- Name: idx_skill_visibility; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_skill_visibility ON public.capability_skill USING btree (visibility, delete_flag);


--
-- Name: idx_sso_identity_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sso_identity_user ON public.agent_sso_identity USING btree (agent_user_id);


--
-- Name: idx_subagent_report_pending; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subagent_report_pending ON public.agent_sub_agent_report USING btree (delivery_status, id) WHERE (delete_flag = 0);


--
-- Name: idx_subagent_report_run; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subagent_report_run ON public.agent_sub_agent_report USING btree (sub_agent_run_id);


--
-- Name: idx_subagent_report_session; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subagent_report_session ON public.agent_sub_agent_report USING btree (parent_session_id, delete_flag);


--
-- Name: idx_subrun_group; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subrun_group ON public.agent_sub_agent_run USING btree (group_id) WHERE ((group_id IS NOT NULL) AND (delete_flag = 0));


--
-- Name: idx_subrun_message_run; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subrun_message_run ON public.agent_sub_agent_run_message USING btree (sub_agent_run_id, delete_flag);


--
-- Name: idx_subrun_parent_tool; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subrun_parent_tool ON public.agent_sub_agent_run USING btree (parent_tool_call_id);


--
-- Name: idx_subrun_run; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subrun_run ON public.agent_sub_agent_run USING btree (run_id, delete_flag);


--
-- Name: idx_subrun_session; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subrun_session ON public.agent_sub_agent_run USING btree (session_id, delete_flag);


--
-- Name: idx_subrun_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subrun_status ON public.agent_sub_agent_run USING btree (session_id, status) WHERE (delete_flag = 0);


--
-- Name: idx_super_agent_owner; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_super_agent_owner ON public.agent_super_agent USING btree (tenant_id, owner_user_id, status) WHERE (delete_flag = false);


--
-- Name: idx_super_agent_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_super_agent_type ON public.agent_super_agent USING btree (tenant_id, agent_type, status) WHERE (delete_flag = false);


--
-- Name: idx_sys_i18n_text_lookup; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sys_i18n_text_lookup ON public.sys_i18n_text USING btree (message_key, locale, status) WHERE (delete_flag = false);


--
-- Name: idx_sys_role_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sys_role_tenant ON public.sys_role USING btree (tenant_id);


--
-- Name: idx_sys_tenant_kind; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sys_tenant_kind ON public.sys_tenant USING btree (tenant_kind);


--
-- Name: idx_sys_tenant_path; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sys_tenant_path ON public.sys_tenant USING btree (path);


--
-- Name: idx_sys_tenant_pid; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sys_tenant_pid ON public.sys_tenant USING btree (pid);


--
-- Name: idx_sys_tenant_root_enterprise; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sys_tenant_root_enterprise ON public.sys_tenant USING btree (root_enterprise_id);


--
-- Name: idx_sys_user_locale_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sys_user_locale_tenant ON public.sys_user_locale USING btree (tenant_id, locale) WHERE (delete_flag = false);


--
-- Name: idx_sys_user_role_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sys_user_role_tenant ON public.sys_user_role USING btree (tenant_id);


--
-- Name: idx_sys_user_tenant_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sys_user_tenant_tenant ON public.sys_user_tenant USING btree (tenant_id);


--
-- Name: idx_sys_user_tenant_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sys_user_tenant_user ON public.sys_user_tenant USING btree (user_id);


--
-- Name: idx_system_dic_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_system_dic_type ON public.system_dic USING btree (dic_type, status, sort_no) WHERE (delete_flag = false);


--
-- Name: idx_task_artifact_task; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_artifact_task ON public.agent_task_artifact USING btree (task_id);


--
-- Name: idx_task_artifact_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_artifact_tenant ON public.agent_task_artifact USING btree (tenant_id);


--
-- Name: idx_task_automation_due; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_automation_due ON public.agent_task_automation USING btree (status, next_fire_at);


--
-- Name: idx_task_automation_log_automation; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_automation_log_automation ON public.agent_task_automation_log USING btree (automation_id, created_at DESC);


--
-- Name: idx_task_automation_log_run; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_automation_log_run ON public.agent_task_automation_log USING btree (run_id);


--
-- Name: idx_task_automation_log_session; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_automation_log_session ON public.agent_task_automation_log USING btree (session_id, created_at DESC);


--
-- Name: idx_task_automation_session; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_automation_session ON public.agent_task_automation USING btree (session_id, status);


--
-- Name: idx_task_automation_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_automation_tenant ON public.agent_task_automation USING btree (tenant_id, status);


--
-- Name: idx_task_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_created ON public.agent_task USING btree (delete_flag, created_at);


--
-- Name: idx_task_session; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_session ON public.agent_task USING btree (session_id);


--
-- Name: idx_thread_router; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_thread_router ON public.agent_thread USING btree (group_router_session_id) WHERE (delete_flag = false);


--
-- Name: idx_timeline_group; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_timeline_group ON public.agent_timeline USING btree (session_id, group_id);


--
-- Name: idx_timeline_ref_approval; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_timeline_ref_approval ON public.agent_timeline USING btree (ref_approval_id);


--
-- Name: idx_timeline_ref_input; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_timeline_ref_input ON public.agent_timeline USING btree (ref_input_message_id) WHERE (ref_input_message_id IS NOT NULL);


--
-- Name: idx_timeline_run; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_timeline_run ON public.agent_timeline USING btree (run_id);


--
-- Name: idx_timeline_run_kind; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_timeline_run_kind ON public.agent_timeline USING btree (run_id, kind) WHERE (delete_flag = 0);


--
-- Name: idx_timeline_subrun; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_timeline_subrun ON public.agent_timeline USING btree (ref_sub_agent_run_id);


--
-- Name: idx_timeline_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_timeline_tenant ON public.agent_timeline USING btree (tenant_id);


--
-- Name: idx_todo_session; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_todo_session ON public.agent_session_todo USING btree (session_id);


--
-- Name: idx_todo_session_run; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_todo_session_run ON public.agent_session_todo USING btree (session_id, run_id);


--
-- Name: idx_tool_approval_device; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tool_approval_device ON public.agent_tool_approval USING btree (connection_id, status) WHERE (delete_flag = 0);


--
-- Name: idx_tool_approval_grant_run; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tool_approval_grant_run ON public.agent_tool_approval_grant USING btree (run_id);


--
-- Name: idx_tool_approval_grant_session; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tool_approval_grant_session ON public.agent_tool_approval_grant USING btree (session_id);


--
-- Name: idx_tool_approval_pending_session; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tool_approval_pending_session ON public.agent_tool_approval USING btree (status, session_id) WHERE (delete_flag = 0);


--
-- Name: idx_tool_approval_run; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tool_approval_run ON public.agent_tool_approval USING btree (run_id);


--
-- Name: idx_tool_approval_session; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tool_approval_session ON public.agent_tool_approval USING btree (session_id);


--
-- Name: idx_tool_approval_source; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tool_approval_source ON public.agent_tool_approval USING btree (source, status, session_id) WHERE (delete_flag = 0);


--
-- Name: idx_tool_call_run_turn; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tool_call_run_turn ON public.agent_tool_call_record USING btree (run_id, turn_no) WHERE ((turn_no IS NOT NULL) AND (delete_flag = 0));


--
-- Name: idx_toolcall_call_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_toolcall_call_id ON public.agent_tool_call_record USING btree (call_id);


--
-- Name: idx_toolcall_run; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_toolcall_run ON public.agent_tool_call_record USING btree (run_id);


--
-- Name: idx_toolcall_run_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_toolcall_run_created ON public.agent_tool_call_record USING btree (run_id, session_id, delete_flag, created_at);


--
-- Name: idx_toolcall_session; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_toolcall_session ON public.agent_tool_call_record USING btree (session_id);


--
-- Name: idx_toolcall_step; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_toolcall_step ON public.agent_tool_call_record USING btree (step_id);


--
-- Name: idx_toolcall_subrun; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_toolcall_subrun ON public.agent_tool_call_record USING btree (sub_agent_run_id);


--
-- Name: idx_user_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_tenant ON public.agent_user USING btree (tenant_id);


--
-- Name: idx_user_token_expiry; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_token_expiry ON public.agent_user_token USING btree (expires_at) WHERE (delete_flag = 0);


--
-- Name: idx_user_token_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_token_user ON public.agent_user_token USING btree (user_id, status, last_used_at DESC) WHERE (delete_flag = 0);


--
-- Name: idx_user_username; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_username ON public.agent_user USING btree (username);


--
-- Name: idx_watchdog_started; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_watchdog_started ON public.agent_watchdog_run USING btree (started_at DESC) WHERE (delete_flag = false);


--
-- Name: idx_work_item_agent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_work_item_agent ON public.agent_work_item USING btree (super_agent_id, status) WHERE (delete_flag = false);


--
-- Name: idx_work_item_agent_priority; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_work_item_agent_priority ON public.agent_work_item USING btree (super_agent_id, priority, id) WHERE (delete_flag = false);


--
-- Name: idx_work_item_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_work_item_created ON public.agent_work_item USING btree (created_at) WHERE (delete_flag = false);


--
-- Name: idx_work_item_dispatching_progress; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_work_item_dispatching_progress ON public.agent_work_item USING btree (last_progress_at) WHERE ((delete_flag = false) AND ((status)::text = 'DISPATCHING'::text));


--
-- Name: idx_work_item_queue; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_work_item_queue ON public.agent_work_item USING btree (status, priority, created_at) WHERE (delete_flag = false);


--
-- Name: idx_work_item_speculation; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_work_item_speculation ON public.agent_work_item USING btree (speculation_key) WHERE (delete_flag = false);


--
-- Name: idx_work_item_status_progress; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_work_item_status_progress ON public.agent_work_item USING btree (status, last_progress_at) WHERE (delete_flag = false);


--
-- Name: idx_work_item_worker; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_work_item_worker ON public.agent_work_item USING btree (worker_session_id) WHERE (delete_flag = false);


--
-- Name: uk_agent_entity_binding; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_agent_entity_binding ON public.agent_entity_binding USING btree (tenant_id, entity_type, entity_id, super_agent_id) WHERE (delete_flag = false);


--
-- Name: uk_agent_local_task_business_active; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_agent_local_task_business_active ON public.agent_device_task USING btree (business_type, business_id) WHERE delete_flag = FALSE AND business_type IS NOT NULL AND business_id IS NOT NULL AND status IN ('PENDING', 'RUNNING');


--
-- Name: uk_agent_local_tool_runtime_name; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_agent_local_tool_runtime_name ON public.agent_device_tool USING btree (connection_id, name) WHERE (delete_flag = false);


--
-- Name: uk_agent_router_fork_child; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_agent_router_fork_child ON public.agent_router_fork USING btree (child_session_id);


--
-- Name: uk_agent_work_item_idem; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_agent_work_item_idem ON public.agent_work_item USING btree (idempotency_key) WHERE ((delete_flag = false) AND (idempotency_key IS NOT NULL));


--
-- Name: uk_background_job_job_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_background_job_job_id ON public.agent_background_job USING btree (job_id);


--
-- Name: uk_biz_application_app_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_biz_application_app_key ON public.biz_application USING btree (app_key) WHERE (delete_flag = false);


--
-- Name: uk_biz_application_grant; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_biz_application_grant ON public.biz_application_grant USING btree (application_id, COALESCE(scene_id, (0)::bigint), grantee_user_id) WHERE (delete_flag = false);


--
-- Name: uk_biz_application_instance; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_biz_application_instance ON public.biz_application_instance USING btree (tenant_id, application_id, scene_id, owner_scope, COALESCE(owner_user_id, (0)::bigint)) WHERE (delete_flag = false);


--
-- Name: uk_biz_application_member; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_biz_application_member ON public.biz_application_member USING btree (application_id, user_id) WHERE (delete_flag = false);


--
-- Name: uk_biz_application_run_idem; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_biz_application_run_idem ON public.biz_application_run USING btree (idempotency_key) WHERE (delete_flag = false);


--
-- Name: uk_biz_application_scene_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_biz_application_scene_key ON public.biz_application_scene USING btree (application_id, scene_key) WHERE (delete_flag = false);


--
-- Name: uk_channel_binding_name; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_channel_binding_name ON public.agent_channel_binding USING btree (channel_type, name) WHERE (delete_flag = false);


--
-- Name: uk_chat_share_token; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_chat_share_token ON public.agent_chat_share USING btree (share_token) WHERE (delete_flag = 0);


--
-- Name: uk_cli_follow; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_cli_follow ON public.capability_cli_follow USING btree (tenant_id, user_id, hub_cli_id) WHERE (delete_flag = 0);


--
-- Name: uk_cli_hub_source; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_cli_hub_source ON public.capability_cli_hub USING btree (tenant_id, source_cli_id) WHERE (delete_flag = 0);


--
-- Name: uk_completions_tenant_business_type; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_completions_tenant_business_type ON public.agent_completions USING btree (tenant_id, business_type) WHERE ((delete_flag = 0) AND (business_type IS NOT NULL) AND ((business_type)::text <> ''::text));


--
-- Name: uk_device_browser_bookmark_client; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_device_browser_bookmark_client ON public.agent_device_browser_bookmark USING btree (owner_user_id, client_bookmark_id) WHERE (delete_flag = false);


--
-- Name: uk_device_browser_bookmark_user_url; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_device_browser_bookmark_user_url ON public.agent_device_browser_bookmark USING btree (owner_user_id, url_hash) WHERE (delete_flag = false);


--
-- Name: uk_device_browser_history_client; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_device_browser_history_client ON public.agent_device_browser_history USING btree (owner_user_id, client_entry_id) WHERE (delete_flag = false);


--
-- Name: uk_device_connection_owner_key_kind; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_device_connection_owner_key_kind ON public.agent_device_connection USING btree (owner_user_id, device_key, connection_kind) WHERE ((delete_flag = false) AND (device_key IS NOT NULL));


--
-- Name: uk_device_owner_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_device_owner_key ON public.agent_device USING btree (tenant_id, owner_user_id, device_key) WHERE ((delete_flag = false) AND (device_key IS NOT NULL));


--
-- Name: uk_device_session_device_connection_session; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_device_session_device_connection_session ON public.agent_device_session USING btree (device_id, connection_id, session_id) WHERE ((delete_flag = false) AND (session_id IS NOT NULL));


--
-- Name: uk_device_token; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_device_token ON public.agent_device USING btree (token_hash) WHERE ((delete_flag = false) AND (token_hash IS NOT NULL));


--
-- Name: uk_doc_folder_instance; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_doc_folder_instance ON public.agent_document_folder USING btree (owner_user_id, instance_id) WHERE ((delete_flag = false) AND (instance_id IS NOT NULL));


--
-- Name: uk_doc_folder_manual_name; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_doc_folder_manual_name ON public.agent_document_folder USING btree (owner_user_id, COALESCE(parent_id, (0)::bigint), name) WHERE ((delete_flag = false) AND (instance_id IS NULL) AND (system_key IS NULL));


--
-- Name: uk_doc_folder_system; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_doc_folder_system ON public.agent_document_folder USING btree (owner_user_id, system_key) WHERE ((delete_flag = false) AND (system_key IS NOT NULL));


--
-- Name: uk_event_dedupe; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_event_dedupe ON public.agent_event USING btree (dedupe_key) WHERE (delete_flag = false);


--
-- Name: uk_event_delivery; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_event_delivery ON public.agent_event_delivery USING btree (event_id, super_agent_id) WHERE (delete_flag = false);


--
-- Name: uk_im_conversation_biz; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_im_conversation_biz ON public.im_conversation USING btree (tenant_id, biz_type, biz_id, biz_purpose, COALESCE(owner_user_id, (0)::bigint)) WHERE ((delete_flag = false) AND (biz_type IS NOT NULL));


--
-- Name: uk_im_conversation_biz_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_im_conversation_biz_key ON public.im_conversation USING btree (tenant_id, biz_key) WHERE ((delete_flag = false) AND (biz_key IS NOT NULL));


--
-- Name: uk_im_conversation_setting; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_im_conversation_setting ON public.im_conversation_setting USING btree (conversation_id, user_id) WHERE (delete_flag = false);


--
-- Name: uk_im_message_client; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_im_message_client ON public.im_message USING btree (conversation_id, client_msg_id) WHERE (delete_flag = false);


--
-- Name: uk_im_message_seq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_im_message_seq ON public.im_message USING btree (conversation_id, seq) WHERE (delete_flag = false);


--
-- Name: uk_im_participant; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_im_participant ON public.im_participant USING btree (conversation_id, participant_type, participant_id) WHERE (delete_flag = false);


--
-- Name: uk_im_read_cursor; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_im_read_cursor ON public.im_read_cursor USING btree (conversation_id, user_id, device_id) WHERE (delete_flag = false);


--
-- Name: uk_input_message_message_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_input_message_message_id ON public.agent_input_message USING btree (message_id) WHERE (delete_flag = false);


--
-- Name: uk_input_message_session_seq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_input_message_session_seq ON public.agent_input_message USING btree (session_id, enqueued_seq) WHERE (delete_flag = false);


--
-- Name: uk_instance_enterprise_group_router; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_instance_enterprise_group_router ON public.agent_instance USING btree (tenant_id) WHERE (((instance_role)::text = 'GROUP_ROUTER'::text) AND (delete_flag = 0) AND ((owner_scope)::text = 'ENTERPRISE'::text));


--
-- Name: uk_instance_enterprise_project_router; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_instance_enterprise_project_router ON public.agent_instance USING btree (tenant_id) WHERE (((instance_role)::text = 'PROJECT_ROUTER'::text) AND (delete_flag = 0) AND ((owner_scope)::text = 'ENTERPRISE'::text));


--
-- Name: uk_instcap_bind; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_instcap_bind ON public.agent_instance_capability USING btree (instance_id, capability_type, capability_id, capability_key) WHERE (delete_flag = 0);


--
-- Name: uk_llm_interaction_run_turn; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_llm_interaction_run_turn ON public.agent_llm_interaction_record USING btree (run_id, turn_no, attempt_no, retry_no) WHERE (((interaction_type)::text = 'CHAT_REPLY'::text) AND (sub_agent_run_id IS NULL) AND (delete_flag = 0));


--
-- Name: uk_local_runtime_token; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_local_runtime_token ON public.agent_device_connection USING btree (token_hash) WHERE (delete_flag = false);


--
-- Name: uk_local_session; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_local_session ON public.agent_device_session USING btree (super_agent_id, thread_id) WHERE (delete_flag = false);


--
-- Name: uk_local_task_delivery; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_local_task_delivery ON public.agent_device_task_delivery USING btree (task_id, delivery_id) WHERE (delete_flag = false);


--
-- Name: uk_mcp_follow; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_mcp_follow ON public.capability_mcp_follow USING btree (user_id, hub_mcp_id) WHERE (delete_flag = 0);


--
-- Name: uk_mcp_hub_source; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_mcp_hub_source ON public.capability_mcp_hub USING btree (tenant_id, source_mcp_id) WHERE ((delete_flag = 0) AND (source_mcp_id IS NOT NULL));


--
-- Name: uk_message_feedback_user_interaction; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_message_feedback_user_interaction ON public.agent_message_feedback USING btree (user_id, interaction_id) WHERE (delete_flag = 0);


--
-- Name: uk_outbound_idempotency; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_outbound_idempotency ON public.agent_outbound_message USING btree (idempotency_key) WHERE (delete_flag = false);


--
-- Name: uk_pm_project_analysis_batch_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_pm_project_analysis_batch_key ON public.pm_project_analysis_batch USING btree (batch_key) WHERE (delete_flag = false);


--
-- Name: uk_pm_project_assistant_config; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_pm_project_assistant_config ON public.pm_project_assistant_config USING btree (project_id) WHERE (delete_flag = false);


--
-- Name: uk_pm_project_assistant_session; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_pm_project_assistant_session ON public.pm_project_assistant_session USING btree (session_id) WHERE (delete_flag = false);


--
-- Name: uk_pm_project_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_pm_project_key ON public.pm_project USING btree (tenant_id, project_key) WHERE (delete_flag = false);


--
-- Name: uk_pm_project_member; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_pm_project_member ON public.pm_project_member USING btree (project_id, user_id) WHERE (delete_flag = false);


--
-- Name: uk_pm_requirement_comment_mention_reply; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_pm_requirement_comment_mention_reply ON public.pm_requirement_comment USING btree (action_key) WHERE ((delete_flag = false) AND ((action_key)::text ~~ 'mention-reply:%'::text));


--
-- Name: uk_pm_requirement_comment_mention_target; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_pm_requirement_comment_mention_target ON public.pm_requirement_comment_mention USING btree (comment_id, mention_type, target_user_id, target_agent_id) WHERE (delete_flag = false);


--
-- Name: uk_pm_requirement_comment_run_action; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_pm_requirement_comment_run_action ON public.pm_requirement_comment USING btree (source_run_id, action_key) WHERE ((delete_flag = false) AND (source_run_id IS NOT NULL) AND (action_key IS NOT NULL));


--
-- Name: uk_pm_requirement_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_pm_requirement_key ON public.pm_requirement USING btree (project_id, requirement_key) WHERE (delete_flag = false);


--
-- Name: uk_provider_enterprise_name; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_provider_enterprise_name ON public.agent_model_provider USING btree (tenant_id, name) WHERE ((delete_flag = 0) AND ((owner_scope)::text = 'ENTERPRISE'::text));


--
-- Name: uk_provider_user_name; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_provider_user_name ON public.agent_model_provider USING btree (tenant_id, created_by, name) WHERE ((delete_flag = 0) AND ((owner_scope)::text = 'USER'::text));


--
-- Name: uk_route_enterprise_default; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_route_enterprise_default ON public.agent_model_route USING btree (tenant_id) WHERE ((is_default = true) AND (delete_flag = 0) AND ((owner_scope)::text = 'ENTERPRISE'::text));


--
-- Name: uk_route_user_default; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_route_user_default ON public.agent_model_route USING btree (tenant_id, created_by) WHERE ((is_default = true) AND (delete_flag = 0) AND ((owner_scope)::text = 'USER'::text));


--
-- Name: uk_run_suspension_open; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_run_suspension_open ON public.agent_run_suspension USING btree (run_id) WHERE delete_flag = FALSE AND state IN ('PREPARING', 'PARKED', 'CLAIMED');


--
-- Name: uk_session_input_pending; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_session_input_pending ON public.agent_session_input USING btree (input_type, input_id) WHERE (((status)::text = 'PENDING'::text) AND (delete_flag = false));


--
-- Name: uk_session_notification_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_session_notification_id ON public.agent_session_notification USING btree (notification_id);


--
-- Name: uk_session_notification_source; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_session_notification_source ON public.agent_session_notification USING btree (source_type, source_id) WHERE (delete_flag = false);


--
-- Name: uk_skill_follow; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_skill_follow ON public.capability_skill_follow USING btree (user_id, hub_skill_id) WHERE (delete_flag = 0);


--
-- Name: uk_skill_hub_source; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_skill_hub_source ON public.capability_skill_hub USING btree (tenant_id, source_skill_id) WHERE ((delete_flag = 0) AND (source_skill_id IS NOT NULL));


--
-- Name: uk_subagent_report_report_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_subagent_report_report_id ON public.agent_sub_agent_report USING btree (report_id);


--
-- Name: uk_subrun_message_seq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_subrun_message_seq ON public.agent_sub_agent_run_message USING btree (sub_agent_run_id, seq) WHERE (delete_flag = 0);


--
-- Name: uk_super_agent_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_super_agent_key ON public.agent_super_agent USING btree (agent_key) WHERE (delete_flag = false);


--
-- Name: uk_sys_i18n_text; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_sys_i18n_text ON public.sys_i18n_text USING btree (tenant_id, message_key, locale) WHERE (delete_flag = false);


--
-- Name: uk_sys_role_tenant_code; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_sys_role_tenant_code ON public.sys_role USING btree (COALESCE(tenant_id, (0)::bigint), code);


--
-- Name: uk_sys_tenant_code; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_sys_tenant_code ON public.sys_tenant USING btree (code) WHERE (delete_flag = 0);


--
-- Name: uk_sys_tenant_path; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_sys_tenant_path ON public.sys_tenant USING btree (path) WHERE (delete_flag = 0);


--
-- Name: uk_sys_user_locale; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_sys_user_locale ON public.sys_user_locale USING btree (user_id, tenant_id) WHERE (delete_flag = false);


--
-- Name: uk_sys_user_role_user_role_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_sys_user_role_user_role_tenant ON public.sys_user_role USING btree (user_id, role_id, COALESCE(tenant_id, (0)::bigint));


--
-- Name: uk_sys_user_tenant_current; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_sys_user_tenant_current ON public.sys_user_tenant USING btree (user_id) WHERE (is_current AND (delete_flag = 0));


--
-- Name: uk_sys_user_tenant_user_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_sys_user_tenant_user_tenant ON public.sys_user_tenant USING btree (user_id, tenant_id) WHERE (delete_flag = 0);


--
-- Name: uk_system_dic_code; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_system_dic_code ON public.system_dic USING btree (dic_type, code) WHERE (delete_flag = false);


--
-- Name: uk_task_automation_log_fire; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_task_automation_log_fire ON public.agent_task_automation_log USING btree (automation_id, scheduled_fire_at);


--
-- Name: uk_thread_external; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_thread_external ON public.agent_thread USING btree (channel_binding_id, external_thread_id) WHERE (delete_flag = false);


--
-- Name: uk_thread_project_external; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_thread_project_external ON public.agent_thread USING btree (tenant_id, external_thread_id) WHERE ((delete_flag = false) AND ((kind)::text = 'PROJECT'::text));


--
-- Name: uk_thread_subscription; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_thread_subscription ON public.agent_thread_subscription USING btree (thread_id, super_agent_id) WHERE (delete_flag = false);


--
-- Name: uk_timeline_approval_ref; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_timeline_approval_ref ON public.agent_timeline USING btree (run_id, ref_approval_id) WHERE (((kind)::text = 'tool_approval'::text) AND (ref_approval_id IS NOT NULL) AND (delete_flag = 0));


--
-- Name: uk_timeline_assistant_ref; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_timeline_assistant_ref ON public.agent_timeline USING btree (run_id, ref_interaction_id) WHERE (((kind)::text = 'assistant'::text) AND (ref_interaction_id IS NOT NULL) AND (delete_flag = 0));


--
-- Name: uk_timeline_clarification_ref; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_timeline_clarification_ref ON public.agent_timeline USING btree (run_id, ref_clarification_id) WHERE (((kind)::text = 'clarification'::text) AND (ref_clarification_id IS NOT NULL) AND (delete_flag = 0));


--
-- Name: uk_timeline_job_ref; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_timeline_job_ref ON public.agent_timeline USING btree (ref_job_id) WHERE ((ref_job_id IS NOT NULL) AND (delete_flag = 0));


--
-- Name: uk_timeline_run_status; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_timeline_run_status ON public.agent_timeline USING btree (run_id) WHERE (((kind)::text = 'run_status'::text) AND (run_id IS NOT NULL) AND (delete_flag = 0));


--
-- Name: uk_timeline_session_seq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_timeline_session_seq ON public.agent_timeline USING btree (session_id, seq);


--
-- Name: uk_timeline_tool_ref; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_timeline_tool_ref ON public.agent_timeline USING btree (run_id, ref_tool_call_id) WHERE (((kind)::text = 'tool'::text) AND (ref_tool_call_id IS NOT NULL) AND (delete_flag = 0));


--
-- Name: uk_tool_approval_grant_run; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_tool_approval_grant_run ON public.agent_tool_approval_grant USING btree (run_id, tool_ref, scope) WHERE (((scope)::text = 'RUN'::text) AND (delete_flag = 0));


--
-- Name: uk_tool_approval_grant_session; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_tool_approval_grant_session ON public.agent_tool_approval_grant USING btree (session_id, tool_ref, scope) WHERE (((scope)::text = 'SESSION'::text) AND (delete_flag = 0));


--
-- Name: uk_tool_approval_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_tool_approval_id ON public.agent_tool_approval USING btree (approval_id) WHERE (delete_flag = 0);


--
-- Name: uk_user_preference_user; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_user_preference_user ON public.agent_user_preference USING btree (user_id) WHERE (delete_flag = false);


--
-- Name: uk_user_token_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_user_token_hash ON public.agent_user_token USING btree (token_hash) WHERE (delete_flag = 0);


--
-- Name: uk_work_item_trigger_event; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_work_item_trigger_event ON public.agent_work_item USING btree (trigger_event_id, super_agent_id) WHERE ((delete_flag = false) AND (trigger_event_id IS NOT NULL));


--
-- Name: agent_api_key trg_apikey_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_apikey_updated_at BEFORE UPDATE ON public.agent_api_key FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: capability_cli trg_cli_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_cli_updated_at BEFORE UPDATE ON public.capability_cli FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: agent_instance trg_instance_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_instance_updated_at BEFORE UPDATE ON public.agent_instance FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: agent_instance_capability trg_instcap_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_instcap_updated_at BEFORE UPDATE ON public.agent_instance_capability FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: capability_mcp trg_mcp_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_mcp_updated_at BEFORE UPDATE ON public.capability_mcp FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: agent_memory trg_memory_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_memory_updated_at BEFORE UPDATE ON public.agent_memory FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: agent_model_provider trg_provider_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_provider_updated_at BEFORE UPDATE ON public.agent_model_provider FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: agent_model_route trg_route_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_route_updated_at BEFORE UPDATE ON public.agent_model_route FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: agent_run trg_run_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_run_updated_at BEFORE UPDATE ON public.agent_run FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: agent_session trg_session_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_session_updated_at BEFORE UPDATE ON public.agent_session FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: capability_skill trg_skill_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_skill_updated_at BEFORE UPDATE ON public.capability_skill FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: agent_sub_agent_run trg_sub_run_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_sub_run_updated_at BEFORE UPDATE ON public.agent_sub_agent_run FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: agent_user trg_user_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_user_updated_at BEFORE UPDATE ON public.agent_user FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: agent_api_key agent_api_key_provider_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_api_key
    ADD CONSTRAINT agent_api_key_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.agent_model_provider(id);


--
-- Name: agent_completions_prompt agent_completions_prompt_completions_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_completions_prompt
    ADD CONSTRAINT agent_completions_prompt_completions_id_fkey FOREIGN KEY (completions_id) REFERENCES public.agent_completions(id);


--
-- Name: agent_instance_capability agent_instance_capability_instance_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_instance_capability
    ADD CONSTRAINT agent_instance_capability_instance_id_fkey FOREIGN KEY (instance_id) REFERENCES public.agent_instance(id);


--
-- Name: agent_model_route agent_model_route_provider_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_model_route
    ADD CONSTRAINT agent_model_route_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.agent_model_provider(id);


--
-- Name: agent_run agent_run_session_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_run
    ADD CONSTRAINT agent_run_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.agent_session(id);


--
-- Name: agent_task_artifact agent_task_artifact_task_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_task_artifact
    ADD CONSTRAINT agent_task_artifact_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.agent_task(id);


--
-- Name: sys_permission sys_permission_parent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_permission
    ADD CONSTRAINT sys_permission_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.sys_permission(id);


--
-- Name: sys_role_permission sys_role_permission_permission_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_role_permission
    ADD CONSTRAINT sys_role_permission_permission_id_fkey FOREIGN KEY (permission_id) REFERENCES public.sys_permission(id);


--
-- Name: sys_role_permission sys_role_permission_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_role_permission
    ADD CONSTRAINT sys_role_permission_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.sys_role(id);


--
-- Name: sys_user_role sys_user_role_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_user_role
    ADD CONSTRAINT sys_user_role_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.sys_role(id);


--
-- Name: sys_user_role sys_user_role_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_user_role
    ADD CONSTRAINT sys_user_role_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.agent_user(id);


--
--


-- ============================================================
-- Built-in resource seed data
-- Consolidated from production built-in resources and legacy migrations.
-- Session/runtime data and tenant business data are intentionally not seeded.
-- ============================================================

SET search_path TO public;


-- Built-in tenants: PLATFORM (id=1) and DEFAULT (id=2)
INSERT INTO sys_tenant (id, code, name, pid, sort_order, status, remark, delete_flag, created_by, updated_by, current_instance_id, default_locale, timezone, tenant_kind, root_enterprise_id, path, depth) VALUES
    (1, 'PLATFORM', '平台租户', NULL, 0, 'ACTIVE', 'Platform tenant: only root, platform administrators and system objects', 0, NULL, NULL, NULL, 'zh-CN', 'Asia/Shanghai', 'PLATFORM', NULL, '/1/', 0),
    (2, 'DEFAULT', '默认租户', 1, 1, 'ACTIVE', 'Default tenant: owner of all existing users and business data', 0, NULL, 'system', 1, 'zh-CN', 'Asia/Shanghai', 'ENTERPRISE', 2, '/1/2/', 1);

-- Built-in roles: platform roles, default tenant roles and global role templates
INSERT INTO sys_role (id, name, code, description, status, remark, created_by, updated_by, tenant_id) VALUES
    (2, '普通用户', 'USER', '普通用户，拥有基本操作权限', 'ACTIVE', NULL, NULL, NULL, NULL),
    (3, '演示账户', 'DEMO', '演示账户，仅拥有只读和基本对话权限', 'ACTIVE', NULL, NULL, NULL, NULL),
    (4, 'Enterprise Admin', 'ENTERPRISE_ADMIN', 'Administrator of the default tenant', 'ACTIVE', NULL, NULL, NULL, 2),
    (5, '普通用户', 'USER', 'Tenant ordinary user', 'ACTIVE', NULL, NULL, NULL, 2),
    (6, 'Enterprise Admin', 'ENTERPRISE_ADMIN', 'Enterprise administrator template', 'ACTIVE', NULL, NULL, NULL, NULL),
    (7, 'Organization Admin', 'ORG_ADMIN', 'Organization administrator template', 'ACTIVE', NULL, NULL, NULL, NULL);

-- Built-in permissions (140 rows, topologically ordered by parent_id)
INSERT INTO sys_permission (id, name, code, type, parent_id, sort, description, status, remark, created_by, updated_by) VALUES
    (1, '个人资料', 'user', 'MENU', NULL, 1, NULL, 'ACTIVE', NULL, NULL, NULL),
    (4, '文档管理', 'document', 'MENU', NULL, 2, NULL, 'ACTIVE', NULL, NULL, NULL),
    (10, '模型供应商', 'model', 'MENU', NULL, 3, NULL, 'ACTIVE', NULL, NULL, NULL),
    (24, '能力管理', 'capability', 'MENU', NULL, 4, NULL, 'ACTIVE', NULL, NULL, NULL),
    (38, '实例管理', 'instance', 'MENU', NULL, 5, NULL, 'ACTIVE', NULL, NULL, NULL),
    (45, '系统设置', 'admin', 'MENU', NULL, 6, NULL, 'ACTIVE', NULL, NULL, NULL),
    (84, 'IM', 'im', 'MENU', NULL, 11, NULL, 'ACTIVE', NULL, NULL, NULL),
    (90, 'Super-Agent', 'super-agent', 'MENU', NULL, 12, NULL, 'ACTIVE', NULL, NULL, NULL),
    (108, '应用管理', 'application', 'MENU', NULL, 13, NULL, 'ACTIVE', NULL, NULL, NULL),
    (2, '修改密码', 'user:password:update', 'BUTTON', 1, 1, NULL, 'ACTIVE', NULL, NULL, NULL),
    (3, '修改资料', 'user:profile:update', 'BUTTON', 1, 2, NULL, 'ACTIVE', NULL, NULL, NULL),
    (5, '文档创建', 'document:create', 'BUTTON', 4, 1, NULL, 'ACTIVE', NULL, NULL, NULL),
    (6, '文档查看', 'document:read', 'BUTTON', 4, 2, NULL, 'ACTIVE', NULL, NULL, NULL),
    (7, '文档编辑', 'document:update', 'BUTTON', 4, 3, NULL, 'ACTIVE', NULL, NULL, NULL),
    (8, '文档删除', 'document:delete', 'BUTTON', 4, 4, NULL, 'ACTIVE', NULL, NULL, NULL),
    (9, '文档分享', 'document:share', 'BUTTON', 4, 5, NULL, 'ACTIVE', NULL, NULL, NULL),
    (11, '供应商创建', 'model:provider:create', 'BUTTON', 10, 1, NULL, 'ACTIVE', NULL, NULL, NULL),
    (12, '供应商查看', 'model:provider:read', 'BUTTON', 10, 2, NULL, 'ACTIVE', NULL, NULL, NULL),
    (13, '供应商编辑', 'model:provider:update', 'BUTTON', 10, 3, NULL, 'ACTIVE', NULL, NULL, NULL),
    (14, '供应商删除', 'model:provider:delete', 'BUTTON', 10, 4, NULL, 'ACTIVE', NULL, NULL, NULL);

INSERT INTO sys_permission (id, name, code, type, parent_id, sort, description, status, remark, created_by, updated_by) VALUES
    (15, 'API密钥创建', 'model:apikey:create', 'BUTTON', 10, 5, NULL, 'ACTIVE', NULL, NULL, NULL),
    (16, 'API密钥查看', 'model:apikey:read', 'BUTTON', 10, 6, NULL, 'ACTIVE', NULL, NULL, NULL),
    (17, 'API密钥编辑', 'model:apikey:update', 'BUTTON', 10, 7, NULL, 'ACTIVE', NULL, NULL, NULL),
    (18, 'API密钥删除', 'model:apikey:delete', 'BUTTON', 10, 8, NULL, 'ACTIVE', NULL, NULL, NULL),
    (19, 'API密钥设为当前', 'model:apikey:set-active', 'BUTTON', 10, 9, NULL, 'ACTIVE', NULL, NULL, NULL),
    (20, '路由创建', 'model:route:create', 'BUTTON', 10, 10, NULL, 'ACTIVE', NULL, NULL, NULL),
    (21, '路由查看', 'model:route:read', 'BUTTON', 10, 11, NULL, 'ACTIVE', NULL, NULL, NULL),
    (22, '路由编辑', 'model:route:update', 'BUTTON', 10, 12, NULL, 'ACTIVE', NULL, NULL, NULL),
    (23, '路由删除', 'model:route:delete', 'BUTTON', 10, 13, NULL, 'ACTIVE', NULL, NULL, NULL),
    (25, 'MCP创建', 'capability:mcp:create', 'BUTTON', 24, 1, NULL, 'ACTIVE', NULL, NULL, NULL),
    (26, 'MCP查看', 'capability:mcp:read', 'BUTTON', 24, 2, NULL, 'ACTIVE', NULL, NULL, NULL),
    (27, 'MCP编辑', 'capability:mcp:update', 'BUTTON', 24, 3, NULL, 'ACTIVE', NULL, NULL, NULL),
    (28, 'MCP删除', 'capability:mcp:delete', 'BUTTON', 24, 4, NULL, 'ACTIVE', NULL, NULL, NULL),
    (29, 'Skill创建', 'capability:skill:create', 'BUTTON', 24, 5, NULL, 'ACTIVE', NULL, NULL, NULL),
    (30, 'Skill查看', 'capability:skill:read', 'BUTTON', 24, 6, NULL, 'ACTIVE', NULL, NULL, NULL),
    (31, 'Skill编辑', 'capability:skill:update', 'BUTTON', 24, 7, NULL, 'ACTIVE', NULL, NULL, NULL),
    (32, 'Skill删除', 'capability:skill:delete', 'BUTTON', 24, 8, NULL, 'ACTIVE', NULL, NULL, NULL),
    (33, 'CLI创建', 'capability:cli:create', 'BUTTON', 24, 9, NULL, 'ACTIVE', NULL, NULL, NULL),
    (34, 'CLI查看', 'capability:cli:read', 'BUTTON', 24, 10, NULL, 'ACTIVE', NULL, NULL, NULL),
    (35, 'CLI编辑', 'capability:cli:update', 'BUTTON', 24, 11, NULL, 'ACTIVE', NULL, NULL, NULL);

INSERT INTO sys_permission (id, name, code, type, parent_id, sort, description, status, remark, created_by, updated_by) VALUES
    (36, 'CLI删除', 'capability:cli:delete', 'BUTTON', 24, 12, NULL, 'ACTIVE', NULL, NULL, NULL),
    (37, '内置能力查看', 'capability:builtin:read', 'BUTTON', 24, 13, NULL, 'ACTIVE', NULL, NULL, NULL),
    (39, '实例创建', 'instance:create', 'BUTTON', 38, 1, NULL, 'ACTIVE', NULL, NULL, NULL),
    (40, '实例查看', 'instance:read', 'BUTTON', 38, 2, NULL, 'ACTIVE', NULL, NULL, NULL),
    (41, '实例编辑', 'instance:update', 'BUTTON', 38, 3, NULL, 'ACTIVE', NULL, NULL, NULL),
    (42, '实例删除', 'instance:delete', 'BUTTON', 38, 4, NULL, 'ACTIVE', NULL, NULL, NULL),
    (43, '实例绑定能力', 'instance:capability:bind', 'BUTTON', 38, 5, NULL, 'ACTIVE', NULL, NULL, NULL),
    (44, '实例解绑能力', 'instance:capability:unbind', 'BUTTON', 38, 6, NULL, 'ACTIVE', NULL, NULL, NULL),
    (51, '用户管理', 'admin:user', 'MENU', 45, 1, NULL, 'ACTIVE', NULL, NULL, NULL),
    (52, '角色管理', 'admin:role', 'MENU', 45, 2, NULL, 'ACTIVE', NULL, NULL, NULL),
    (53, '权限管理', 'admin:permission', 'MENU', 45, 3, NULL, 'ACTIVE', NULL, NULL, NULL),
    (54, '系统配置', 'admin:settings', 'MENU', 45, 4, NULL, 'ACTIVE', NULL, NULL, NULL),
    (64, '实例绑定模型', 'instance:bind-model', 'BUTTON', 38, 7, NULL, 'ACTIVE', NULL, NULL, NULL),
    (65, '审计日志', 'admin:audit-log', 'MENU', 45, 5, '操作审计日志', 'ACTIVE', NULL, NULL, NULL),
    (67, '身份源管理', 'admin:identity-provider', 'MENU', 45, 7, 'SSO/OIDC 身份源管理', 'ACTIVE', NULL, NULL, NULL),
    (72, 'Completions 管理', 'admin:completions', 'MENU', 45, 8, '单次 LLM 能力（completions）管理', 'ACTIVE', NULL, NULL, NULL),
    (77, '任务管理', 'admin:tasks', 'MENU', 45, 9, '目标驱动多轮任务（tasks）管理', 'ACTIVE', NULL, NULL, NULL),
    (81, 'Skill发布', 'capability:skill:publish', 'BUTTON', 24, 14, NULL, 'ACTIVE', NULL, NULL, NULL),
    (82, 'Skill安装', 'capability:skill:install', 'BUTTON', 24, 15, NULL, 'ACTIVE', NULL, NULL, NULL),
    (83, 'MCP测试', 'capability:mcp:test', 'BUTTON', 24, 5, NULL, 'ACTIVE', NULL, NULL, NULL);

INSERT INTO sys_permission (id, name, code, type, parent_id, sort, description, status, remark, created_by, updated_by) VALUES
    (85, 'Conversation Read', 'im:conversation:read', 'BUTTON', 84, 1, NULL, 'ACTIVE', NULL, NULL, NULL),
    (86, 'Conversation Create', 'im:conversation:create', 'BUTTON', 84, 2, NULL, 'ACTIVE', NULL, NULL, NULL),
    (87, 'Conversation Update', 'im:conversation:update', 'BUTTON', 84, 3, NULL, 'ACTIVE', NULL, NULL, NULL),
    (88, 'Message Send', 'im:message:send', 'BUTTON', 84, 4, NULL, 'ACTIVE', NULL, NULL, NULL),
    (89, 'Member Manage', 'im:member:manage', 'BUTTON', 84, 5, NULL, 'ACTIVE', NULL, NULL, NULL),
    (91, 'Super-Agent Read', 'super-agent:read', 'BUTTON', 90, 1, NULL, 'ACTIVE', NULL, NULL, NULL),
    (92, 'Super-Agent Create', 'super-agent:create', 'BUTTON', 90, 2, NULL, 'ACTIVE', NULL, NULL, NULL),
    (93, 'Super-Agent Update', 'super-agent:update', 'BUTTON', 90, 3, NULL, 'ACTIVE', NULL, NULL, NULL),
    (94, 'Super-Agent Delete', 'super-agent:delete', 'BUTTON', 90, 4, NULL, 'ACTIVE', NULL, NULL, NULL),
    (95, '字典管理', 'admin:dictionary', 'MENU', 45, 8, '系统字典维护', 'ACTIVE', NULL, NULL, NULL),
    (100, 'Tenant', 'admin:tenant', 'MENU', 45, 5, NULL, 'ACTIVE', NULL, NULL, NULL),
    (106, 'Tenant Provider', 'model:provider:tenant', 'BUTTON', 10, 90, NULL, 'ACTIVE', NULL, NULL, NULL),
    (107, 'Tenant Instance', 'instance:tenant', 'BUTTON', 38, 90, NULL, 'ACTIVE', NULL, NULL, NULL),
    (109, '查看应用', 'application:read', 'BUTTON', 108, 1, NULL, 'ACTIVE', NULL, NULL, NULL),
    (110, '新建应用', 'application:create', 'BUTTON', 108, 2, NULL, 'ACTIVE', NULL, NULL, NULL),
    (111, '编辑应用', 'application:update', 'BUTTON', 108, 3, NULL, 'ACTIVE', NULL, NULL, NULL),
    (112, '删除应用', 'application:delete', 'BUTTON', 108, 4, NULL, 'ACTIVE', NULL, NULL, NULL),
    (113, '管理租户应用', 'application:tenant:manage', 'BUTTON', 108, 5, NULL, 'ACTIVE', NULL, NULL, NULL),
    (114, '管理应用成员', 'application:member:manage', 'BUTTON', 108, 6, NULL, 'ACTIVE', NULL, NULL, NULL),
    (115, '查看场景', 'application:scene:read', 'BUTTON', 108, 7, NULL, 'ACTIVE', NULL, NULL, NULL);

INSERT INTO sys_permission (id, name, code, type, parent_id, sort, description, status, remark, created_by, updated_by) VALUES
    (116, '新建场景', 'application:scene:create', 'BUTTON', 108, 8, NULL, 'ACTIVE', NULL, NULL, NULL),
    (117, '编辑场景', 'application:scene:update', 'BUTTON', 108, 9, NULL, 'ACTIVE', NULL, NULL, NULL),
    (118, '删除场景', 'application:scene:delete', 'BUTTON', 108, 10, NULL, 'ACTIVE', NULL, NULL, NULL),
    (119, '校验场景配置', 'application:scene:validate', 'BUTTON', 108, 11, NULL, 'ACTIVE', NULL, NULL, NULL),
    (120, 'Enterprise', 'admin:enterprise', 'MENU', 45, 9, NULL, 'ACTIVE', NULL, NULL, NULL),
    (131, 'Organization', 'admin:organization', 'MENU', 45, 10, NULL, 'ACTIVE', NULL, NULL, NULL),
    (139, 'CLI Publish', 'capability:cli:publish', 'BUTTON', 24, 16, NULL, 'ACTIVE', NULL, NULL, NULL),
    (140, 'CLI Install', 'capability:cli:install', 'BUTTON', 24, 17, NULL, 'ACTIVE', NULL, NULL, NULL),
    (46, '设置查看', 'admin:settings:read', 'BUTTON', 54, 1, NULL, 'ACTIVE', NULL, NULL, NULL),
    (47, '设置修改', 'admin:settings:update', 'BUTTON', 54, 2, NULL, 'ACTIVE', NULL, NULL, NULL),
    (48, 'AES密钥重新生成', 'admin:settings:regenerate-aes', 'BUTTON', 54, 3, NULL, 'ACTIVE', NULL, NULL, NULL),
    (49, '角色查看', 'admin:role:read', 'BUTTON', 52, 4, NULL, 'ACTIVE', NULL, NULL, NULL),
    (50, '角色分配', 'admin:role:assign', 'BUTTON', 52, 5, NULL, 'ACTIVE', NULL, NULL, NULL),
    (55, '用户查看', 'admin:user:read', 'BUTTON', 51, 1, NULL, 'ACTIVE', NULL, NULL, NULL),
    (56, '用户分配角色', 'admin:user:assign-role', 'BUTTON', 51, 2, NULL, 'ACTIVE', NULL, NULL, NULL),
    (57, '权限查看', 'admin:permission:read', 'BUTTON', 53, 1, NULL, 'ACTIVE', NULL, NULL, NULL),
    (58, '权限创建', 'admin:permission:create', 'BUTTON', 53, 2, NULL, 'ACTIVE', NULL, NULL, NULL),
    (59, '权限编辑', 'admin:permission:update', 'BUTTON', 53, 3, NULL, 'ACTIVE', NULL, NULL, NULL),
    (60, '权限删除', 'admin:permission:delete', 'BUTTON', 53, 4, NULL, 'ACTIVE', NULL, NULL, NULL),
    (61, '角色创建', 'admin:role:create', 'BUTTON', 52, 1, NULL, 'ACTIVE', NULL, NULL, NULL);

INSERT INTO sys_permission (id, name, code, type, parent_id, sort, description, status, remark, created_by, updated_by) VALUES
    (62, '角色编辑', 'admin:role:update', 'BUTTON', 52, 2, NULL, 'ACTIVE', NULL, NULL, NULL),
    (63, '角色删除', 'admin:role:delete', 'BUTTON', 52, 3, NULL, 'ACTIVE', NULL, NULL, NULL),
    (66, '审计日志查看', 'admin:audit-log:read', 'BUTTON', 65, 1, NULL, 'ACTIVE', NULL, NULL, NULL),
    (68, '身份源查看', 'admin:identity-provider:read', 'BUTTON', 67, 1, NULL, 'ACTIVE', NULL, NULL, NULL),
    (69, '身份源创建', 'admin:identity-provider:create', 'BUTTON', 67, 2, NULL, 'ACTIVE', NULL, NULL, NULL),
    (70, '身份源修改', 'admin:identity-provider:update', 'BUTTON', 67, 3, NULL, 'ACTIVE', NULL, NULL, NULL),
    (71, '身份源删除', 'admin:identity-provider:delete', 'BUTTON', 67, 4, NULL, 'ACTIVE', NULL, NULL, NULL),
    (73, 'Completions 查看', 'admin:completions:read', 'BUTTON', 72, 1, NULL, 'ACTIVE', NULL, NULL, NULL),
    (74, 'Completions 创建', 'admin:completions:create', 'BUTTON', 72, 2, NULL, 'ACTIVE', NULL, NULL, NULL),
    (75, 'Completions 修改', 'admin:completions:update', 'BUTTON', 72, 3, NULL, 'ACTIVE', NULL, NULL, NULL),
    (76, 'Completions 删除', 'admin:completions:delete', 'BUTTON', 72, 4, NULL, 'ACTIVE', NULL, NULL, NULL),
    (78, '任务查看', 'admin:tasks:read', 'BUTTON', 77, 1, NULL, 'ACTIVE', NULL, NULL, NULL),
    (79, '任务创建', 'admin:tasks:create', 'BUTTON', 77, 2, NULL, 'ACTIVE', NULL, NULL, NULL),
    (80, '任务更新', 'admin:tasks:update', 'BUTTON', 77, 3, NULL, 'ACTIVE', NULL, NULL, NULL),
    (96, '字典查看', 'admin:dictionary:read', 'BUTTON', 95, 1, NULL, 'ACTIVE', NULL, NULL, NULL),
    (97, '字典创建', 'admin:dictionary:create', 'BUTTON', 95, 2, NULL, 'ACTIVE', NULL, NULL, NULL),
    (98, '字典修改', 'admin:dictionary:update', 'BUTTON', 95, 3, NULL, 'ACTIVE', NULL, NULL, NULL),
    (99, '字典删除', 'admin:dictionary:delete', 'BUTTON', 95, 4, NULL, 'ACTIVE', NULL, NULL, NULL),
    (101, 'Tenant read', 'admin:tenant:read', 'BUTTON', 100, 1, NULL, 'ACTIVE', NULL, NULL, NULL),
    (102, 'Tenant create', 'admin:tenant:create', 'BUTTON', 100, 2, NULL, 'ACTIVE', NULL, NULL, NULL);

INSERT INTO sys_permission (id, name, code, type, parent_id, sort, description, status, remark, created_by, updated_by) VALUES
    (103, 'Tenant update', 'admin:tenant:update', 'BUTTON', 100, 3, NULL, 'ACTIVE', NULL, NULL, NULL),
    (104, 'Tenant delete', 'admin:tenant:delete', 'BUTTON', 100, 4, NULL, 'ACTIVE', NULL, NULL, NULL),
    (105, 'Tenant assign', 'admin:tenant:assign', 'BUTTON', 100, 5, NULL, 'ACTIVE', NULL, NULL, NULL),
    (121, 'Enterprise read', 'admin:enterprise:read', 'BUTTON', 120, 1, NULL, 'ACTIVE', NULL, NULL, NULL),
    (122, 'Enterprise create', 'admin:enterprise:create', 'BUTTON', 120, 2, NULL, 'ACTIVE', NULL, NULL, NULL),
    (123, 'Enterprise update', 'admin:enterprise:update', 'BUTTON', 120, 3, NULL, 'ACTIVE', NULL, NULL, NULL),
    (124, 'Enterprise delete', 'admin:enterprise:delete', 'BUTTON', 120, 4, NULL, 'ACTIVE', NULL, NULL, NULL),
    (125, 'Enterprise assign', 'admin:enterprise:assign', 'BUTTON', 120, 5, NULL, 'ACTIVE', NULL, NULL, NULL),
    (126, 'Enterprise SSO read', 'admin:enterprise:identity-provider:read', 'BUTTON', 120, 6, NULL, 'ACTIVE', NULL, NULL, NULL),
    (127, 'Enterprise SSO create', 'admin:enterprise:identity-provider:create', 'BUTTON', 120, 7, NULL, 'ACTIVE', NULL, NULL, NULL),
    (128, 'Enterprise SSO update', 'admin:enterprise:identity-provider:update', 'BUTTON', 120, 8, NULL, 'ACTIVE', NULL, NULL, NULL),
    (129, 'Enterprise SSO delete', 'admin:enterprise:identity-provider:delete', 'BUTTON', 120, 9, NULL, 'ACTIVE', NULL, NULL, NULL),
    (130, 'Enterprise audit read', 'admin:enterprise:audit-log:read', 'BUTTON', 120, 10, NULL, 'ACTIVE', NULL, NULL, NULL),
    (132, 'Organization read', 'admin:organization:read', 'BUTTON', 131, 1, NULL, 'ACTIVE', NULL, NULL, NULL),
    (133, 'Organization create', 'admin:organization:create', 'BUTTON', 131, 2, NULL, 'ACTIVE', NULL, NULL, NULL),
    (134, 'Organization update', 'admin:organization:update', 'BUTTON', 131, 3, NULL, 'ACTIVE', NULL, NULL, NULL),
    (135, 'Organization delete', 'admin:organization:delete', 'BUTTON', 131, 4, NULL, 'ACTIVE', NULL, NULL, NULL),
    (136, 'Organization assign', 'admin:organization:assign', 'BUTTON', 131, 5, NULL, 'ACTIVE', NULL, NULL, NULL),
    (137, 'Organization audit read', 'admin:organization:audit-log:read', 'BUTTON', 131, 6, NULL, 'ACTIVE', NULL, NULL, NULL),
    (138, 'Create child organization', 'org:create-child', 'BUTTON', 131, 7, NULL, 'ACTIVE', NULL, NULL, NULL);

-- Built-in role permission matrix (483 rows; DEMO follows production current grants)
INSERT INTO sys_role_permission (role_id, permission_id, status) VALUES
    (2, 108, 'ACTIVE'),
    (2, 110, 'ACTIVE'),
    (2, 112, 'ACTIVE'),
    (2, 114, 'ACTIVE'),
    (2, 109, 'ACTIVE'),
    (2, 116, 'ACTIVE'),
    (2, 118, 'ACTIVE'),
    (2, 115, 'ACTIVE'),
    (2, 117, 'ACTIVE'),
    (2, 119, 'ACTIVE'),
    (2, 111, 'ACTIVE'),
    (2, 24, 'ACTIVE'),
    (2, 37, 'ACTIVE'),
    (2, 33, 'ACTIVE'),
    (2, 36, 'ACTIVE'),
    (2, 140, 'ACTIVE'),
    (2, 139, 'ACTIVE'),
    (2, 34, 'ACTIVE'),
    (2, 35, 'ACTIVE'),
    (2, 25, 'ACTIVE'),
    (2, 28, 'ACTIVE'),
    (2, 26, 'ACTIVE'),
    (2, 83, 'ACTIVE'),
    (2, 27, 'ACTIVE'),
    (2, 29, 'ACTIVE'),
    (2, 32, 'ACTIVE'),
    (2, 82, 'ACTIVE'),
    (2, 81, 'ACTIVE'),
    (2, 30, 'ACTIVE'),
    (2, 31, 'ACTIVE');

INSERT INTO sys_role_permission (role_id, permission_id, status) VALUES
    (2, 4, 'ACTIVE'),
    (2, 5, 'ACTIVE'),
    (2, 8, 'ACTIVE'),
    (2, 6, 'ACTIVE'),
    (2, 9, 'ACTIVE'),
    (2, 7, 'ACTIVE'),
    (2, 84, 'ACTIVE'),
    (2, 86, 'ACTIVE'),
    (2, 85, 'ACTIVE'),
    (2, 87, 'ACTIVE'),
    (2, 89, 'ACTIVE'),
    (2, 88, 'ACTIVE'),
    (2, 38, 'ACTIVE'),
    (2, 64, 'ACTIVE'),
    (2, 43, 'ACTIVE'),
    (2, 44, 'ACTIVE'),
    (2, 39, 'ACTIVE'),
    (2, 42, 'ACTIVE'),
    (2, 40, 'ACTIVE'),
    (2, 41, 'ACTIVE'),
    (2, 10, 'ACTIVE'),
    (2, 15, 'ACTIVE'),
    (2, 18, 'ACTIVE'),
    (2, 16, 'ACTIVE'),
    (2, 19, 'ACTIVE'),
    (2, 17, 'ACTIVE'),
    (2, 11, 'ACTIVE'),
    (2, 14, 'ACTIVE'),
    (2, 12, 'ACTIVE'),
    (2, 13, 'ACTIVE');

INSERT INTO sys_role_permission (role_id, permission_id, status) VALUES
    (2, 20, 'ACTIVE'),
    (2, 23, 'ACTIVE'),
    (2, 21, 'ACTIVE'),
    (2, 22, 'ACTIVE'),
    (2, 90, 'ACTIVE'),
    (2, 92, 'ACTIVE'),
    (2, 94, 'ACTIVE'),
    (2, 91, 'ACTIVE'),
    (2, 93, 'ACTIVE'),
    (2, 1, 'ACTIVE'),
    (2, 2, 'ACTIVE'),
    (2, 3, 'ACTIVE'),
    (3, 66, 'ACTIVE'),
    (3, 57, 'ACTIVE'),
    (3, 49, 'ACTIVE'),
    (3, 46, 'ACTIVE'),
    (3, 55, 'ACTIVE'),
    (3, 37, 'ACTIVE'),
    (3, 34, 'ACTIVE'),
    (3, 26, 'ACTIVE'),
    (3, 30, 'ACTIVE'),
    (3, 6, 'ACTIVE'),
    (3, 64, 'ACTIVE'),
    (3, 40, 'ACTIVE'),
    (3, 16, 'ACTIVE'),
    (3, 12, 'ACTIVE'),
    (3, 21, 'ACTIVE'),
    (4, 45, 'ACTIVE'),
    (4, 72, 'ACTIVE'),
    (4, 74, 'ACTIVE');

INSERT INTO sys_role_permission (role_id, permission_id, status) VALUES
    (4, 76, 'ACTIVE'),
    (4, 73, 'ACTIVE'),
    (4, 75, 'ACTIVE'),
    (4, 130, 'ACTIVE'),
    (4, 127, 'ACTIVE'),
    (4, 129, 'ACTIVE'),
    (4, 126, 'ACTIVE'),
    (4, 128, 'ACTIVE'),
    (4, 131, 'ACTIVE'),
    (4, 136, 'ACTIVE'),
    (4, 137, 'ACTIVE'),
    (4, 133, 'ACTIVE'),
    (4, 135, 'ACTIVE'),
    (4, 132, 'ACTIVE'),
    (4, 134, 'ACTIVE'),
    (4, 52, 'ACTIVE'),
    (4, 50, 'ACTIVE'),
    (4, 61, 'ACTIVE'),
    (4, 63, 'ACTIVE'),
    (4, 49, 'ACTIVE'),
    (4, 62, 'ACTIVE'),
    (4, 77, 'ACTIVE'),
    (4, 79, 'ACTIVE'),
    (4, 78, 'ACTIVE'),
    (4, 80, 'ACTIVE'),
    (4, 100, 'ACTIVE'),
    (4, 105, 'ACTIVE'),
    (4, 102, 'ACTIVE'),
    (4, 104, 'ACTIVE'),
    (4, 101, 'ACTIVE');

INSERT INTO sys_role_permission (role_id, permission_id, status) VALUES
    (4, 103, 'ACTIVE'),
    (4, 51, 'ACTIVE'),
    (4, 56, 'ACTIVE'),
    (4, 55, 'ACTIVE'),
    (4, 108, 'ACTIVE'),
    (4, 110, 'ACTIVE'),
    (4, 112, 'ACTIVE'),
    (4, 114, 'ACTIVE'),
    (4, 109, 'ACTIVE'),
    (4, 116, 'ACTIVE'),
    (4, 118, 'ACTIVE'),
    (4, 115, 'ACTIVE'),
    (4, 117, 'ACTIVE'),
    (4, 119, 'ACTIVE'),
    (4, 113, 'ACTIVE'),
    (4, 111, 'ACTIVE'),
    (4, 24, 'ACTIVE'),
    (4, 37, 'ACTIVE'),
    (4, 33, 'ACTIVE'),
    (4, 36, 'ACTIVE'),
    (4, 140, 'ACTIVE'),
    (4, 139, 'ACTIVE'),
    (4, 34, 'ACTIVE'),
    (4, 35, 'ACTIVE'),
    (4, 25, 'ACTIVE'),
    (4, 28, 'ACTIVE'),
    (4, 26, 'ACTIVE'),
    (4, 83, 'ACTIVE'),
    (4, 27, 'ACTIVE'),
    (4, 29, 'ACTIVE');

INSERT INTO sys_role_permission (role_id, permission_id, status) VALUES
    (4, 32, 'ACTIVE'),
    (4, 82, 'ACTIVE'),
    (4, 81, 'ACTIVE'),
    (4, 30, 'ACTIVE'),
    (4, 31, 'ACTIVE'),
    (4, 4, 'ACTIVE'),
    (4, 5, 'ACTIVE'),
    (4, 8, 'ACTIVE'),
    (4, 6, 'ACTIVE'),
    (4, 9, 'ACTIVE'),
    (4, 7, 'ACTIVE'),
    (4, 84, 'ACTIVE'),
    (4, 86, 'ACTIVE'),
    (4, 85, 'ACTIVE'),
    (4, 87, 'ACTIVE'),
    (4, 89, 'ACTIVE'),
    (4, 88, 'ACTIVE'),
    (4, 38, 'ACTIVE'),
    (4, 64, 'ACTIVE'),
    (4, 43, 'ACTIVE'),
    (4, 44, 'ACTIVE'),
    (4, 39, 'ACTIVE'),
    (4, 42, 'ACTIVE'),
    (4, 40, 'ACTIVE'),
    (4, 107, 'ACTIVE'),
    (4, 41, 'ACTIVE'),
    (4, 10, 'ACTIVE'),
    (4, 15, 'ACTIVE'),
    (4, 18, 'ACTIVE'),
    (4, 16, 'ACTIVE');

INSERT INTO sys_role_permission (role_id, permission_id, status) VALUES
    (4, 19, 'ACTIVE'),
    (4, 17, 'ACTIVE'),
    (4, 11, 'ACTIVE'),
    (4, 14, 'ACTIVE'),
    (4, 12, 'ACTIVE'),
    (4, 106, 'ACTIVE'),
    (4, 13, 'ACTIVE'),
    (4, 20, 'ACTIVE'),
    (4, 23, 'ACTIVE'),
    (4, 21, 'ACTIVE'),
    (4, 22, 'ACTIVE'),
    (4, 138, 'ACTIVE'),
    (4, 90, 'ACTIVE'),
    (4, 92, 'ACTIVE'),
    (4, 94, 'ACTIVE'),
    (4, 91, 'ACTIVE'),
    (4, 93, 'ACTIVE'),
    (4, 1, 'ACTIVE'),
    (4, 2, 'ACTIVE'),
    (4, 3, 'ACTIVE'),
    (5, 108, 'ACTIVE'),
    (5, 110, 'ACTIVE'),
    (5, 112, 'ACTIVE'),
    (5, 114, 'ACTIVE'),
    (5, 109, 'ACTIVE'),
    (5, 116, 'ACTIVE'),
    (5, 118, 'ACTIVE'),
    (5, 115, 'ACTIVE'),
    (5, 117, 'ACTIVE'),
    (5, 119, 'ACTIVE');

INSERT INTO sys_role_permission (role_id, permission_id, status) VALUES
    (5, 111, 'ACTIVE'),
    (5, 24, 'ACTIVE'),
    (5, 37, 'ACTIVE'),
    (5, 33, 'ACTIVE'),
    (5, 36, 'ACTIVE'),
    (5, 140, 'ACTIVE'),
    (5, 139, 'ACTIVE'),
    (5, 34, 'ACTIVE'),
    (5, 35, 'ACTIVE'),
    (5, 25, 'ACTIVE'),
    (5, 28, 'ACTIVE'),
    (5, 26, 'ACTIVE'),
    (5, 83, 'ACTIVE'),
    (5, 27, 'ACTIVE'),
    (5, 29, 'ACTIVE'),
    (5, 32, 'ACTIVE'),
    (5, 82, 'ACTIVE'),
    (5, 81, 'ACTIVE'),
    (5, 30, 'ACTIVE'),
    (5, 31, 'ACTIVE'),
    (5, 4, 'ACTIVE'),
    (5, 5, 'ACTIVE'),
    (5, 8, 'ACTIVE'),
    (5, 6, 'ACTIVE'),
    (5, 9, 'ACTIVE'),
    (5, 7, 'ACTIVE'),
    (5, 84, 'ACTIVE'),
    (5, 86, 'ACTIVE'),
    (5, 85, 'ACTIVE'),
    (5, 87, 'ACTIVE');

INSERT INTO sys_role_permission (role_id, permission_id, status) VALUES
    (5, 89, 'ACTIVE'),
    (5, 88, 'ACTIVE'),
    (5, 38, 'ACTIVE'),
    (5, 64, 'ACTIVE'),
    (5, 43, 'ACTIVE'),
    (5, 44, 'ACTIVE'),
    (5, 39, 'ACTIVE'),
    (5, 42, 'ACTIVE'),
    (5, 40, 'ACTIVE'),
    (5, 41, 'ACTIVE'),
    (5, 10, 'ACTIVE'),
    (5, 15, 'ACTIVE'),
    (5, 18, 'ACTIVE'),
    (5, 16, 'ACTIVE'),
    (5, 19, 'ACTIVE'),
    (5, 17, 'ACTIVE'),
    (5, 11, 'ACTIVE'),
    (5, 14, 'ACTIVE'),
    (5, 12, 'ACTIVE'),
    (5, 13, 'ACTIVE'),
    (5, 20, 'ACTIVE'),
    (5, 23, 'ACTIVE'),
    (5, 21, 'ACTIVE'),
    (5, 22, 'ACTIVE'),
    (5, 90, 'ACTIVE'),
    (5, 92, 'ACTIVE'),
    (5, 94, 'ACTIVE'),
    (5, 91, 'ACTIVE'),
    (5, 93, 'ACTIVE'),
    (5, 1, 'ACTIVE');

INSERT INTO sys_role_permission (role_id, permission_id, status) VALUES
    (5, 2, 'ACTIVE'),
    (5, 3, 'ACTIVE'),
    (6, 45, 'ACTIVE'),
    (6, 72, 'ACTIVE'),
    (6, 74, 'ACTIVE'),
    (6, 76, 'ACTIVE'),
    (6, 73, 'ACTIVE'),
    (6, 75, 'ACTIVE'),
    (6, 130, 'ACTIVE'),
    (6, 127, 'ACTIVE'),
    (6, 129, 'ACTIVE'),
    (6, 126, 'ACTIVE'),
    (6, 128, 'ACTIVE'),
    (6, 131, 'ACTIVE'),
    (6, 136, 'ACTIVE'),
    (6, 137, 'ACTIVE'),
    (6, 133, 'ACTIVE'),
    (6, 135, 'ACTIVE'),
    (6, 132, 'ACTIVE'),
    (6, 134, 'ACTIVE'),
    (6, 52, 'ACTIVE'),
    (6, 50, 'ACTIVE'),
    (6, 61, 'ACTIVE'),
    (6, 63, 'ACTIVE'),
    (6, 49, 'ACTIVE'),
    (6, 62, 'ACTIVE'),
    (6, 77, 'ACTIVE'),
    (6, 79, 'ACTIVE'),
    (6, 78, 'ACTIVE'),
    (6, 80, 'ACTIVE');

INSERT INTO sys_role_permission (role_id, permission_id, status) VALUES
    (6, 100, 'ACTIVE'),
    (6, 105, 'ACTIVE'),
    (6, 102, 'ACTIVE'),
    (6, 104, 'ACTIVE'),
    (6, 101, 'ACTIVE'),
    (6, 103, 'ACTIVE'),
    (6, 51, 'ACTIVE'),
    (6, 56, 'ACTIVE'),
    (6, 55, 'ACTIVE'),
    (6, 108, 'ACTIVE'),
    (6, 110, 'ACTIVE'),
    (6, 112, 'ACTIVE'),
    (6, 114, 'ACTIVE'),
    (6, 109, 'ACTIVE'),
    (6, 116, 'ACTIVE'),
    (6, 118, 'ACTIVE'),
    (6, 115, 'ACTIVE'),
    (6, 117, 'ACTIVE'),
    (6, 119, 'ACTIVE'),
    (6, 113, 'ACTIVE'),
    (6, 111, 'ACTIVE'),
    (6, 24, 'ACTIVE'),
    (6, 37, 'ACTIVE'),
    (6, 33, 'ACTIVE'),
    (6, 36, 'ACTIVE'),
    (6, 140, 'ACTIVE'),
    (6, 139, 'ACTIVE'),
    (6, 34, 'ACTIVE'),
    (6, 35, 'ACTIVE'),
    (6, 25, 'ACTIVE');

INSERT INTO sys_role_permission (role_id, permission_id, status) VALUES
    (6, 28, 'ACTIVE'),
    (6, 26, 'ACTIVE'),
    (6, 83, 'ACTIVE'),
    (6, 27, 'ACTIVE'),
    (6, 29, 'ACTIVE'),
    (6, 32, 'ACTIVE'),
    (6, 82, 'ACTIVE'),
    (6, 81, 'ACTIVE'),
    (6, 30, 'ACTIVE'),
    (6, 31, 'ACTIVE'),
    (6, 4, 'ACTIVE'),
    (6, 5, 'ACTIVE'),
    (6, 8, 'ACTIVE'),
    (6, 6, 'ACTIVE'),
    (6, 9, 'ACTIVE'),
    (6, 7, 'ACTIVE'),
    (6, 84, 'ACTIVE'),
    (6, 86, 'ACTIVE'),
    (6, 85, 'ACTIVE'),
    (6, 87, 'ACTIVE'),
    (6, 89, 'ACTIVE'),
    (6, 88, 'ACTIVE'),
    (6, 38, 'ACTIVE'),
    (6, 64, 'ACTIVE'),
    (6, 43, 'ACTIVE'),
    (6, 44, 'ACTIVE'),
    (6, 39, 'ACTIVE'),
    (6, 42, 'ACTIVE'),
    (6, 40, 'ACTIVE'),
    (6, 107, 'ACTIVE');

INSERT INTO sys_role_permission (role_id, permission_id, status) VALUES
    (6, 41, 'ACTIVE'),
    (6, 10, 'ACTIVE'),
    (6, 15, 'ACTIVE'),
    (6, 18, 'ACTIVE'),
    (6, 16, 'ACTIVE'),
    (6, 19, 'ACTIVE'),
    (6, 17, 'ACTIVE'),
    (6, 11, 'ACTIVE'),
    (6, 14, 'ACTIVE'),
    (6, 12, 'ACTIVE'),
    (6, 106, 'ACTIVE'),
    (6, 13, 'ACTIVE'),
    (6, 20, 'ACTIVE'),
    (6, 23, 'ACTIVE'),
    (6, 21, 'ACTIVE'),
    (6, 22, 'ACTIVE'),
    (6, 138, 'ACTIVE'),
    (6, 90, 'ACTIVE'),
    (6, 92, 'ACTIVE'),
    (6, 94, 'ACTIVE'),
    (6, 91, 'ACTIVE'),
    (6, 93, 'ACTIVE'),
    (6, 1, 'ACTIVE'),
    (6, 2, 'ACTIVE'),
    (6, 3, 'ACTIVE'),
    (7, 45, 'ACTIVE'),
    (7, 72, 'ACTIVE'),
    (7, 73, 'ACTIVE'),
    (7, 131, 'ACTIVE'),
    (7, 136, 'ACTIVE');

INSERT INTO sys_role_permission (role_id, permission_id, status) VALUES
    (7, 137, 'ACTIVE'),
    (7, 132, 'ACTIVE'),
    (7, 134, 'ACTIVE'),
    (7, 52, 'ACTIVE'),
    (7, 50, 'ACTIVE'),
    (7, 61, 'ACTIVE'),
    (7, 63, 'ACTIVE'),
    (7, 49, 'ACTIVE'),
    (7, 62, 'ACTIVE'),
    (7, 77, 'ACTIVE'),
    (7, 79, 'ACTIVE'),
    (7, 78, 'ACTIVE'),
    (7, 80, 'ACTIVE'),
    (7, 100, 'ACTIVE'),
    (7, 105, 'ACTIVE'),
    (7, 101, 'ACTIVE'),
    (7, 103, 'ACTIVE'),
    (7, 51, 'ACTIVE'),
    (7, 56, 'ACTIVE'),
    (7, 55, 'ACTIVE'),
    (7, 108, 'ACTIVE'),
    (7, 110, 'ACTIVE'),
    (7, 112, 'ACTIVE'),
    (7, 114, 'ACTIVE'),
    (7, 109, 'ACTIVE'),
    (7, 116, 'ACTIVE'),
    (7, 118, 'ACTIVE'),
    (7, 115, 'ACTIVE'),
    (7, 117, 'ACTIVE'),
    (7, 119, 'ACTIVE');

INSERT INTO sys_role_permission (role_id, permission_id, status) VALUES
    (7, 113, 'ACTIVE'),
    (7, 111, 'ACTIVE'),
    (7, 24, 'ACTIVE'),
    (7, 37, 'ACTIVE'),
    (7, 33, 'ACTIVE'),
    (7, 36, 'ACTIVE'),
    (7, 140, 'ACTIVE'),
    (7, 139, 'ACTIVE'),
    (7, 34, 'ACTIVE'),
    (7, 35, 'ACTIVE'),
    (7, 25, 'ACTIVE'),
    (7, 28, 'ACTIVE'),
    (7, 26, 'ACTIVE'),
    (7, 83, 'ACTIVE'),
    (7, 27, 'ACTIVE'),
    (7, 29, 'ACTIVE'),
    (7, 32, 'ACTIVE'),
    (7, 82, 'ACTIVE'),
    (7, 81, 'ACTIVE'),
    (7, 30, 'ACTIVE'),
    (7, 31, 'ACTIVE'),
    (7, 4, 'ACTIVE'),
    (7, 5, 'ACTIVE'),
    (7, 8, 'ACTIVE'),
    (7, 6, 'ACTIVE'),
    (7, 9, 'ACTIVE'),
    (7, 7, 'ACTIVE'),
    (7, 84, 'ACTIVE'),
    (7, 86, 'ACTIVE'),
    (7, 85, 'ACTIVE');

INSERT INTO sys_role_permission (role_id, permission_id, status) VALUES
    (7, 87, 'ACTIVE'),
    (7, 89, 'ACTIVE'),
    (7, 88, 'ACTIVE'),
    (7, 38, 'ACTIVE'),
    (7, 64, 'ACTIVE'),
    (7, 43, 'ACTIVE'),
    (7, 44, 'ACTIVE'),
    (7, 39, 'ACTIVE'),
    (7, 42, 'ACTIVE'),
    (7, 40, 'ACTIVE'),
    (7, 41, 'ACTIVE'),
    (7, 10, 'ACTIVE'),
    (7, 15, 'ACTIVE'),
    (7, 18, 'ACTIVE'),
    (7, 16, 'ACTIVE'),
    (7, 19, 'ACTIVE'),
    (7, 17, 'ACTIVE'),
    (7, 11, 'ACTIVE'),
    (7, 14, 'ACTIVE'),
    (7, 12, 'ACTIVE'),
    (7, 13, 'ACTIVE'),
    (7, 20, 'ACTIVE'),
    (7, 23, 'ACTIVE'),
    (7, 21, 'ACTIVE'),
    (7, 22, 'ACTIVE'),
    (7, 90, 'ACTIVE'),
    (7, 92, 'ACTIVE'),
    (7, 94, 'ACTIVE'),
    (7, 91, 'ACTIVE'),
    (7, 93, 'ACTIVE');

INSERT INTO sys_role_permission (role_id, permission_id, status) VALUES
    (7, 1, 'ACTIVE'),
    (7, 2, 'ACTIVE'),
    (7, 3, 'ACTIVE');

-- Built-in position dictionary: 6 migrated positions + production DAILY position
INSERT INTO system_dic (id, dic_type, code, name_cn, name_en, sort_no, status, remark, delete_flag, created_by, updated_by) VALUES
    (1, 'POSITION', 'FINANCE', '财务专家', 'Finance Specialist', 1, 'ACTIVE', NULL, FALSE, NULL, NULL),
    (2, 'POSITION', 'RECRUITING', '招聘专家', 'Recruiting Specialist', 2, 'ACTIVE', NULL, FALSE, NULL, NULL),
    (3, 'POSITION', 'LEGAL', '法务专家', 'Legal Specialist', 3, 'ACTIVE', NULL, FALSE, NULL, NULL),
    (4, 'POSITION', 'MARKETING', '市场专家', 'Marketing Specialist', 4, 'ACTIVE', NULL, FALSE, NULL, NULL),
    (5, 'POSITION', 'PRODUCT', '产品专家', 'Product Specialist', 5, 'ACTIVE', NULL, FALSE, NULL, NULL),
    (6, 'POSITION', 'TECH', '技术专家', 'Technology Specialist', 6, 'ACTIVE', NULL, FALSE, NULL, NULL),
    (7, 'POSITION', 'DAILY', '日常助手', 'Daily Assist', 0, 'ACTIVE', NULL, FALSE, 'admin', 'admin');

-- Built-in system-projects application i18n texts (28 rows)
INSERT INTO sys_i18n_text (id, tenant_id, message_key, locale, text, status, remark, delete_flag, created_by, updated_by) VALUES
    (1, 0, 'application.system.projects.name', 'zh-CN', '项目空间', 'ACTIVE', NULL, FALSE, NULL, 'system'),
    (2, 0, 'application.system.projects.name', 'en-US', 'Project Workspace', 'ACTIVE', NULL, FALSE, NULL, 'system'),
    (3, 0, 'application.system.projects.description', 'zh-CN', '项目、需求、成员与项目分身', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (4, 0, 'application.system.projects.description', 'en-US', 'Projects, requirements, members, and project agents', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (5, 0, 'application.system.projects.scene.project-list.name', 'zh-CN', '项目列表', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (6, 0, 'application.system.projects.scene.project-list.name', 'en-US', 'Projects', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (7, 0, 'application.system.projects.scene.project-list.description', 'zh-CN', '查看和管理项目', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (8, 0, 'application.system.projects.scene.project-list.description', 'en-US', 'View and manage projects', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (9, 0, 'application.system.projects.scene.requirement-board.name', 'zh-CN', '需求看板', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (10, 0, 'application.system.projects.scene.requirement-board.name', 'en-US', 'Requirement Board', 'ACTIVE', NULL, FALSE, NULL, NULL);

INSERT INTO sys_i18n_text (id, tenant_id, message_key, locale, text, status, remark, delete_flag, created_by, updated_by) VALUES
    (11, 0, 'application.system.projects.scene.requirement-board.description', 'zh-CN', '按状态查看和推进需求', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (12, 0, 'application.system.projects.scene.requirement-board.description', 'en-US', 'Track and move requirements by status', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (13, 0, 'application.system.projects.scene.project-qa.name', 'zh-CN', '项目问答', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (14, 0, 'application.system.projects.scene.project-qa.name', 'en-US', 'Project Q&A', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (15, 0, 'application.system.projects.scene.project-qa.description', 'zh-CN', '围绕项目与需求向分身提问', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (16, 0, 'application.system.projects.scene.project-qa.description', 'en-US', 'Ask the project agent about projects and requirements', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (17, 0, 'application.system.projects.scene.project-qa.welcome', 'zh-CN', '可以问我项目进度、需求风险、成员分工。', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (18, 0, 'application.system.projects.scene.project-qa.welcome', 'en-US', 'Ask me about project progress, requirement risks, or ownership.', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (19, 0, 'application.system.projects.scene.project-qa.suggestion.1', 'zh-CN', '本周有哪些高风险需求？', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (20, 0, 'application.system.projects.scene.project-qa.suggestion.1', 'en-US', 'Which requirements are high risk this week?', 'ACTIVE', NULL, FALSE, NULL, NULL);

INSERT INTO sys_i18n_text (id, tenant_id, message_key, locale, text, status, remark, delete_flag, created_by, updated_by) VALUES
    (21, 0, 'application.system.projects.scene.project-qa.suggestion.2', 'zh-CN', '汇总待评审需求', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (22, 0, 'application.system.projects.scene.project-qa.suggestion.2', 'en-US', 'Summarize requirements pending review', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (23, 0, 'application.system.projects.scene.weekly-report.name', 'zh-CN', '项目周报', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (24, 0, 'application.system.projects.scene.weekly-report.name', 'en-US', 'Weekly Project Report', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (25, 0, 'application.system.projects.scene.weekly-report.description', 'zh-CN', '每周汇总项目进展与风险', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (26, 0, 'application.system.projects.scene.weekly-report.description', 'en-US', 'Weekly project progress and risk summary', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (27, 0, 'application.system.projects.scene.weekly-report.goal', 'zh-CN', '汇总本周项目进展与风险', 'ACTIVE', NULL, FALSE, NULL, NULL),
    (28, 0, 'application.system.projects.scene.weekly-report.goal', 'en-US', 'Summarize this week''s project progress and risks', 'ACTIVE', NULL, FALSE, NULL, NULL);

-- Built-in system-projects application
INSERT INTO biz_application (id, tenant_id, app_key, name, name_key, description, description_key, default_locale, icon, app_type, entry_mode, entry_key, owner_user_id, sort_order, config, status, remark, delete_flag, created_by, updated_by, entry_url, active_rule, app_version, compatible_as, allowed_origins, health_url, owner_scope) VALUES
    (1, 0, 'system-projects', NULL, 'application.system.projects.name', NULL, 'application.system.projects.description', 'zh-CN', 'FolderKanban', 'SYSTEM', 'NATIVE', 'PROJECTS', NULL, 10, '{"contextScopes":["PROJECT","REQUIREMENT"],"defaultAgentPolicy":"PROJECT_BOUND"}'::jsonb, 'ACTIVE', NULL, FALSE, NULL, 'system', NULL, NULL, NULL, NULL, NULL, NULL, 'PLATFORM');

-- Built-in system-projects scenes
INSERT INTO biz_application_scene (id, tenant_id, application_id, scene_key, name, name_key, description, description_key, default_locale, scene_type, config, sort_order, status, remark, delete_flag, created_by, updated_by) VALUES
    (1, 0, 1, 'requirement-board', NULL, 'application.system.projects.scene.requirement-board.name', NULL, 'application.system.projects.scene.requirement-board.description', 'zh-CN', 'PAGE', '{"entryKey":"REQUIREMENT_BOARD","renderMode":"NATIVE"}'::jsonb, 20, 'ACTIVE', NULL, FALSE, NULL, NULL),
    (2, 0, 1, 'project-list', NULL, 'application.system.projects.scene.project-list.name', NULL, 'application.system.projects.scene.project-list.description', 'zh-CN', 'PAGE', '{"entryKey":"PROJECT_LIST","renderMode":"NATIVE"}'::jsonb, 10, 'ACTIVE', NULL, FALSE, NULL, NULL),
    (3, 0, 1, 'weekly-report', NULL, 'application.system.projects.scene.weekly-report.name', NULL, 'application.system.projects.scene.weekly-report.description', 'zh-CN', 'PERIODIC', '{"cron":"0 18 * * FRI","enabled":false,"runMode":"READ","timezone":"Asia/Shanghai","goalTemplateKey":"application.system.projects.scene.weekly-report.goal"}'::jsonb, 40, 'ACTIVE', NULL, FALSE, NULL, NULL),
    (4, 0, 1, 'project-qa', NULL, 'application.system.projects.scene.project-qa.name', NULL, 'application.system.projects.scene.project-qa.description', 'zh-CN', 'QA', '{"welcomeKey":"application.system.projects.scene.project-qa.welcome","contextScopes":["APPLICATION","PROJECT","REQUIREMENT"],"suggestionKeys":["application.system.projects.scene.project-qa.suggestion.1","application.system.projects.scene.project-qa.suggestion.2"]}'::jsonb, 30, 'ACTIVE', NULL, FALSE, NULL, NULL);

-- Bootstrap super administrator account (fresh-install initial credential; change after first login)
INSERT INTO agent_user (id, username, password, display_name, email, avatar, english_name, super_admin, status, delete_flag, tenant_id, created_by, updated_by, last_login_at, last_login_ip, last_login_ua) VALUES
    (1, 'admin', '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9', 'Administrator', NULL, NULL, NULL, 'YES', 'ACTIVE', 0, 1, NULL, NULL, NULL, NULL, NULL);

-- Platform tenant binding for bootstrap administrator
INSERT INTO sys_user_tenant (id, user_id, tenant_id, visibility, is_current, status, remark, delete_flag, created_by, updated_by) VALUES
    (1, 1, 1, 'TENANT_SUBTREE', TRUE, 'ACTIVE', NULL, 0, NULL, NULL);

-- Built-in system configuration (18 active keys; production secrets are not copied)
INSERT INTO agent_system_config (id, config_group, config_key, config_value, is_secret, description, delete_flag, created_by, updated_by) VALUES
    (1, 'security', 'crypto.aes-key', '', TRUE, 'AES-256-GCM encryption key (auto-generated, base64)', 0, NULL, NULL),
    (2, 'chrome', 'chrome.extension-token', '', FALSE, 'Chrome extension callback authentication token', 0, NULL, NULL),
    (3, 'web-read', 'web-read.jina-api-key', '', TRUE, 'Jina Reader API key for web page reading', 0, NULL, NULL);

INSERT INTO agent_system_config (id, config_group, config_key, config_value, is_secret, description, delete_flag, created_by, updated_by) VALUES
    (4, 'rate-limit', 'rate-limit.login-max-attempts', '5', FALSE, 'Maximum login attempts per time window', 0, NULL, NULL),
    (5, 'rate-limit', 'rate-limit.login-window-minutes', '1', FALSE, 'Login rate limit time window (minutes)', 0, NULL, NULL),
    (6, 'sso', 'sso.base-url', 'https://as.buukle.top', FALSE, 'SSO 回调地址基础 URL', 0, NULL, NULL);

INSERT INTO agent_system_config (id, config_group, config_key, config_value, is_secret, description, delete_flag, created_by, updated_by) VALUES
    (7, 'plugin', 'plugin.download-url', '/system/config/plugin/download', FALSE, 'Chrome 插件安装包下载地址（应用内上传托管，或填写外链；留空不展示入口）', 0, NULL, NULL),
    (9, 'plugin', 'plugin.store-url', 'https://chromewebstore.google.com/detail/cpjaeggemhjndbnepjifgckodnlfhfkg?utm_source=item-share-cb', FALSE, 'Chrome 插件应用市场（Chrome Web Store）下载地址；留空不展示应用市场选项', 0, NULL, NULL),
    (11, 'llm', 'llm.defaults-config', '{"temperature":0,"thinking":true,"parallel_tool_calls":true,"include_usage":true}', FALSE, 'LLM 采样默认配置（JSON，与实例/Completions config 同形状；如 {"temperature":0.2}，留空不设默认）', 0, NULL, NULL);

INSERT INTO agent_system_config (id, config_group, config_key, config_value, is_secret, description, delete_flag, created_by, updated_by) VALUES
    (12, 'session', 'session.cleanup-enabled', 'true', FALSE, '历史会话清理开关（true=启用定时清理；清理为硬删不可逆，出问题先关此项）', 0, NULL, NULL),
    (13, 'session', 'session.cleanup-retention-days', '7', FALSE, '会话数据保留天数：created_at 与 updated_at 均早于该天数的 session 及其关联数据会被清理（默认 7）', 0, NULL, NULL),
    (14, 'session', 'session.file-retention-days', '7', FALSE, '截图与聊天附件保留天数（agent_file_store；单张截图上限 8MB，是磁盘占用大头，默认 7）', 0, NULL, NULL);

INSERT INTO agent_system_config (id, config_group, config_key, config_value, is_secret, description, delete_flag, created_by, updated_by) VALUES
    (15, 'session', 'session.cleanup-log-retention-days', '90', FALSE, '会话清理执行记录保留天数（agent_session_cleanup_run；每天至多一条自动记录，量很小，但会无限增长）', 0, NULL, NULL),
    (16, 'skill', 'skill.auto-update-enabled', 'true', FALSE, 'Skill Hub 自动同步总开关（true=定时扫描并同步；false=只保留手动触发）', 0, NULL, NULL),
    (17, 'skill', 'skill.sync-log-retention-days', '30', FALSE, 'Skill 自动同步执行记录保留天数（capability_skill_sync_run；每轮扫描一行）', 0, NULL, NULL);

INSERT INTO agent_system_config (id, config_group, config_key, config_value, is_secret, description, delete_flag, created_by, updated_by) VALUES
    (19, 'plugin', 'plugin.min-extension-version', '1.0.187', FALSE, 'Chrome 插件最低要求版本（低于它的扩展会在 popup 提示升级；留空=不提示）。发布包版本由 deploy.yml 从 tag 生成：v1.0.NNN-alpha → 1.0.NNN', 0, NULL, NULL),
    (20, 'super-agent', 'super-agent.router-system-prompt', '', FALSE, '全局 Agent Router 系统提示词；为空时使用代码内置默认模板', 0, NULL, NULL),
    (21, 'tenant', 'tenant.resource-template', '[{"name": "Tenant Default Provider", "type": "model_provider", "baseUrl": "https://api.deepseek.com"}, {"type": "model_route", "company": "deepseek", "provider": "Tenant Default Provider", "isDefault": true, "modelName": "deepseek-flash", "maxInputTokens": 128000, "maxOutputTokens": 4096, "supportsAttachment": false}, {"name": "Group Router", "type": "instance", "route": "deepseek-flash", "description": "Tenant group-level dispatcher", "businessType": "SUPER_AGENT", "instanceRole": "GROUP_ROUTER", "allowWidgetSession": false, "allowConsoleSession": false}, {"name": "Project Assistant", "type": "instance", "route": "deepseek-flash", "description": "Tenant-level assistant for the project space", "businessType": "SUPER_AGENT", "instanceRole": "PROJECT_ROUTER", "allowWidgetSession": false, "allowConsoleSession": true}, {"name": "简历解析", "type": "completions", "route": "deepseek-flash", "config": "{\"temperature\": 0.1, \"thinking\": false}", "promptUser": "{{input}}", "description": "从简历信息提取结构化字段（Bole: resume_parse）", "inputSchema": "{\"type\":\"object\",\"required\":[\"resumeText\"],\"properties\":{\"resumeText\":{\"type\":\"string\",\"description\":\"简历原始文本\"},\"candidateId\":{\"type\":\"integer\",\"description\":\"Bole 候选人 id\"}}}", "businessType": "resume_parse", "outputSchema": "{\"type\":\"object\",\"required\":[\"name\",\"summary\"],\"properties\":{\"name\":{\"type\":\"string\"},\"phone\":{\"type\":\"string\"},\"email\":{\"type\":\"string\"},\"gender\":{\"type\":\"string\"},\"age\":{\"type\":\"integer\"},\"education\":{\"type\":\"array\",\"items\":{\"type\":\"object\",\"properties\":{\"school\":{\"type\":\"string\"},\"degree\":{\"type\":\"string\"},\"major\":{\"type\":\"string\"},\"startDate\":{\"type\":\"string\"},\"endDate\":{\"type\":\"string\"}}}},\"workExperience\":{\"type\":\"array\",\"items\":{\"type\":\"object\",\"properties\":{\"company\":{\"type\":\"string\"},\"title\":{\"type\":\"string\"},\"startDate\":{\"type\":\"string\"},\"endDate\":{\"type\":\"string\"},\"description\":{\"type\":\"string\"}}}},\"currentCity\":{\"type\":\"string\",\"description\":\"现居城市/所在地名称，如 上海\"},\"nationality\":{\"type\":\"string\",\"description\":\"候选人国籍，如 中国/China\"},\"currentCountry\":{\"type\":\"string\",\"description\":\"当前所在国家，如 中国/China\"},\"projectExperience\":{\"type\":\"array\",\"items\":{\"type\":\"object\",\"properties\":{\"projectName\":{\"type\":\"string\"},\"role\":{\"type\":\"string\"},\"startDate\":{\"type\":\"string\"},\"endDate\":{\"type\":\"string\"},\"responsibilities\":{\"type\":\"string\"}}}},\"skills\":{\"type\":\"array\",\"items\":{\"type\":\"string\"}},\"summary\":{\"type\":\"string\"}}}", "promptSystem": "你是资深招聘顾问，从简历信息提取结构化字段。只输出 JSON，不要额外说明。"}, {"name": "5 维匹配", "type": "completions", "route": "deepseek-flash", "config": "{\"temperature\": 0.2, \"thinking\": false}", "promptUser": "{{input}}", "description": "按技能/职位/行业/目标公司/年限 5 维评分（Bole: five_dim_match）", "inputSchema": "{\"type\":\"object\",\"required\":[\"candidateProfile\",\"jobRequirement\"],\"properties\":{\"candidateProfile\":{\"type\":\"object\",\"description\":\"候选人画像\"},\"jobRequirement\":{\"type\":\"object\",\"description\":\"职位要求\"}}}", "businessType": "five_dim_match", "outputSchema": "{\"type\":\"object\",\"required\":[\"scores\",\"overall\"],\"properties\":{\"scores\":{\"type\":\"object\",\"properties\":{\"skill\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":100},\"position\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":100},\"industry\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":100},\"targetCompany\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":100},\"years\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":100}}},\"overall\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":100},\"comment\":{\"type\":\"string\"}}}", "promptSystem": "你是资深猎头顾问，请基于候选人画像与职位要求，按以下5个维度进行匹配度评分(0-100)：1.技能匹配(skill)：候选人技能与JD要求的吻合度 2.职位匹配(position)：当前职位与目标岗位的对齐度 3.行业经验(industry)：候选人所在行业与目标行业的相关度 4.目标公司经验(targetCompany)：候选人的公司背景与目标公司tier的匹配度 5.工作年限(years)：工作年限与岗位要求的匹配度。对每个维度给出0-100分的整数评分和简短评语(comment)。如果某些维度信息不足，基于已有信息合理推断。只输出JSON，不要额外说明。"}, {"name": "AI 触达话术", "type": "completions", "route": "deepseek-flash", "config": "{\"temperature\": 0.7, \"thinking\": false}", "promptUser": "{{input}}", "description": "生成面向候选人的暖场触达话术（Bole: outreach）", "inputSchema": "{\"type\":\"object\",\"required\":[\"candidate\"],\"properties\":{\"candidate\":{\"type\":\"object\",\"description\":\"候选人信息\"},\"job\":{\"type\":\"object\",\"description\":\"职位信息\"},\"channel\":{\"type\":\"string\",\"description\":\"触达渠道，如 wechat/email\"}}}", "businessType": "outreach", "outputSchema": "{\"type\":\"object\",\"required\":[\"message\"],\"properties\":{\"message\":{\"type\":\"string\",\"description\":\"触达话术文案\"}}}", "promptSystem": "你是招聘顾问，为候选人生成自然真诚的暖场触达话术。只输出 JSON。"}, {"name": "自然语言搜索", "type": "completions", "route": "deepseek-flash", "config": "{\"temperature\": 0.1, \"thinking\": false}", "promptUser": "{{input}}", "description": "将自然语言寻访需求解析为结构化筛选条件（Bole: nl_search）", "inputSchema": "{\"type\":\"object\",\"required\":[\"query\"],\"properties\":{\"query\":{\"type\":\"string\",\"description\":\"自然语言寻访需求\"}}}", "businessType": "nl_search", "outputSchema": "{\"type\":\"object\",\"properties\":{\"industry\":{\"type\":\"string\"},\"skills\":{\"type\":\"array\",\"items\":{\"type\":\"string\"}},\"city\":{\"type\":\"string\"},\"education\":{\"type\":\"string\"},\"minYears\":{\"type\":\"integer\"},\"maxYears\":{\"type\":\"integer\"},\"minSalary\":{\"type\":\"integer\"},\"summary\":{\"type\":\"string\"}}}", "promptSystem": "你将自然语言寻访需求解析为结构化筛选条件(industry/skills/city/education/minYears/maxYears/minSalary/summary)。只输出 JSON。"}, {"name": "组织收集", "type": "completions", "route": "deepseek-flash", "config": "{\"temperature\": 0.1, \"thinking\": false}", "promptUser": "{{input}}", "description": "根据目标公司整理组织架构与联系信息（Bole: org_collect）", "inputSchema": "{\"type\":\"object\",\"required\":[\"company\"],\"properties\":{\"company\":{\"type\":\"string\",\"description\":\"目标公司名称\"},\"depth\":{\"type\":\"integer\",\"description\":\"收集层级深度\"}}}", "businessType": "org_collect", "outputSchema": "{\"type\":\"object\",\"properties\":{\"departments\":{\"type\":\"array\",\"items\":{\"type\":\"object\",\"properties\":{\"name\":{\"type\":\"string\"},\"manager\":{\"type\":\"string\"},\"contact\":{\"type\":\"string\"}}}},\"note\":{\"type\":\"string\"}}}", "promptSystem": "你根据目标公司整理组织架构与联系信息。只输出 JSON。"}, {"name": "评估报告推荐理由", "type": "completions", "route": "deepseek-flash", "config": "{\"temperature\": 0.3, \"thinking\": false}", "promptUser": "{{input}}", "description": "面向客户生成推荐理由（Bole: recommend_reason）", "inputSchema": "{\"type\":\"object\",\"required\":[\"candidate\",\"position\"],\"properties\":{\"candidate\":{\"type\":\"object\",\"description\":\"候选人画像\"},\"position\":{\"type\":\"object\",\"description\":\"职位要求\"},\"customer\":{\"type\":\"object\",\"description\":\"客户信息\"}}}", "businessType": "recommend_reason", "outputSchema": "{\"type\":\"object\",\"required\":[\"reason\"],\"properties\":{\"reason\":{\"type\":\"string\"},\"highlights\":{\"type\":\"array\",\"items\":{\"type\":\"string\"}},\"risks\":{\"type\":\"array\",\"items\":{\"type\":\"string\"}}}}", "promptSystem": "你面向客户生成候选人推荐理由，突出亮点并提示风险。只输出 JSON。"}, {"name": "AI 面试题", "type": "completions", "route": "deepseek-flash", "config": "{\"temperature\": 0.6, \"thinking\": false}", "promptUser": "{{input}}", "description": "按岗位画像与简历差距生成面试题（Bole: interview_questions）", "inputSchema": "{\"type\":\"object\",\"required\":[\"jobProfile\",\"resume\"],\"properties\":{\"jobProfile\":{\"type\":\"object\",\"description\":\"岗位画像\"},\"resume\":{\"type\":\"object\",\"description\":\"候选人简历\"}}}", "businessType": "interview_questions", "outputSchema": "{\"type\":\"object\",\"required\":[\"questions\"],\"properties\":{\"questions\":{\"type\":\"array\",\"items\":{\"type\":\"object\",\"properties\":{\"dimension\":{\"type\":\"string\"},\"type\":{\"type\":\"string\",\"enum\":[\"behavioral\",\"technical\",\"situational\"]},\"content\":{\"type\":\"string\"}}}}}}", "promptSystem": "你根据岗位画像与候选人简历差距生成面试题(questions:[{dimension,type,content}])。只输出 JSON。"}, {"name": "岗位画像生成", "type": "completions", "route": "deepseek-flash", "config": "{\"temperature\":0.3,\"thinking\":false}", "promptUser": "{{input}}", "description": "按 JD 与基础信息生成岗位 9 区块画像（Bole: profile_generate）", "inputSchema": "{\"type\":\"object\",\"required\":[\"title\",\"jd\"],\"properties\":{\"clientName\":{\"type\":\"string\",\"description\":\"客户名称\"},\"title\":{\"type\":\"string\",\"description\":\"职位名称\"},\"jd\":{\"type\":\"string\",\"description\":\"职位描述\"},\"department\":{\"type\":\"string\",\"description\":\"所属部门\"},\"salaryMin\":{\"type\":\"number\",\"description\":\"最低年薪(元)\"},\"salaryMax\":{\"type\":\"number\",\"description\":\"最高年薪(元)\"},\"workCity\":{\"type\":\"string\",\"description\":\"工作城市\"},\"jobCategory\":{\"type\":\"string\",\"description\":\"职能/行业\"},\"priority\":{\"type\":\"string\",\"description\":\"优先级\"},\"recruitType\":{\"type\":\"string\",\"description\":\"招聘类型\"},\"recruitCount\":{\"type\":\"integer\",\"description\":\"招聘人数\"},\"candidateNationality\":{\"type\":\"string\",\"description\":\"目标候选人国籍\"},\"country\":{\"type\":\"string\",\"description\":\"国家/地区\"},\"salaryType\":{\"type\":\"string\",\"description\":\"薪资类型\"},\"salaryUnit\":{\"type\":\"string\",\"description\":\"薪资单位\"},\"feeAmount\":{\"type\":\"string\",\"description\":\"服务费\"},\"paymentMethod\":{\"type\":\"string\",\"description\":\"付款方式\"},\"status\":{\"type\":\"string\",\"description\":\"职位状态\"},\"warrantyPeriod\":{\"type\":\"integer\",\"description\":\"保证期(天)\"},\"interviewRounds\":{\"type\":\"integer\",\"description\":\"面试轮次\"},\"budgetVsMarket\":{\"type\":\"string\",\"description\":\"预算对比市场\"},\"expectedJoin\":{\"type\":\"string\",\"description\":\"期望到岗时间\"},\"expectedFill\":{\"type\":\"string\",\"description\":\"期望完成时间\"},\"remarks\":{\"type\":\"string\",\"description\":\"备注\"}}}", "businessType": "profile_generate", "outputSchema": "{\"type\":\"object\",\"required\":[\"hard\",\"target\",\"experience\",\"ability\",\"character\",\"keywords\",\"search\",\"preference\",\"aiSummary\"],\"properties\":{\"positionId\":{\"type\":\"integer\"},\"hard\":{\"type\":\"object\",\"properties\":{\"degree\":{\"type\":\"string\"},\"years\":{\"type\":\"string\"},\"industry\":{\"type\":\"string\"},\"skills\":{\"type\":\"array\",\"items\":{\"type\":\"string\"}},\"background\":{\"type\":\"string\"}}},\"target\":{\"type\":\"object\",\"properties\":{\"tier\":{\"type\":\"string\"},\"industry\":{\"type\":\"string\"},\"level\":{\"type\":\"string\"},\"salary\":{\"type\":\"string\"},\"companies\":{\"type\":\"array\",\"items\":{\"type\":\"object\",\"properties\":{\"name\":{\"type\":\"string\"},\"tier\":{\"type\":\"string\"},\"fit\":{\"type\":\"string\"},\"reason\":{\"type\":\"string\"}}}}}},\"experience\":{\"type\":\"object\",\"properties\":{\"years\":{\"type\":\"string\"},\"manageYears\":{\"type\":\"string\"},\"industryExp\":{\"type\":\"string\"},\"stability\":{\"type\":\"string\"}}},\"ability\":{\"type\":\"object\",\"properties\":{\"coreSkills\":{\"type\":\"array\",\"items\":{\"type\":\"string\"}},\"plusSkills\":{\"type\":\"array\",\"items\":{\"type\":\"string\"}}}},\"character\":{\"type\":\"object\",\"properties\":{\"traits\":{\"type\":\"array\",\"items\":{\"type\":\"string\"}}}},\"keywords\":{\"type\":\"array\",\"items\":{\"type\":\"object\",\"properties\":{\"keyword\":{\"type\":\"string\"},\"category\":{\"type\":\"string\"},\"priority\":{\"type\":\"string\"},\"remark\":{\"type\":\"string\"}}}},\"search\":{\"type\":\"object\",\"properties\":{\"desc\":{\"type\":\"string\"},\"linkedin\":{\"type\":\"string\"},\"maimai\":{\"type\":\"string\"},\"boss\":{\"type\":\"string\"},\"liepin\":{\"type\":\"string\"},\"skillWords\":{\"type\":\"array\",\"items\":{\"type\":\"string\"}},\"companyWords\":{\"type\":\"array\",\"items\":{\"type\":\"string\"}},\"excludeWords\":{\"type\":\"array\",\"items\":{\"type\":\"string\"}},\"platforms\":{\"type\":\"array\",\"items\":{\"type\":\"string\"}}}},\"preference\":{\"type\":\"object\",\"properties\":{\"interviewerFocus\":{\"type\":\"string\"},\"highFreq\":{\"type\":\"array\",\"items\":{\"type\":\"string\"}},\"keywords\":{\"type\":\"array\",\"items\":{\"type\":\"string\"}},\"salarySensitivity\":{\"type\":\"string\"},\"interviewStyle\":{\"type\":\"string\"},\"eliminate\":{\"type\":\"array\",\"items\":{\"type\":\"string\"}},\"sinkFeedback\":{\"type\":\"string\"}}},\"aiSummary\":{\"type\":\"string\"}}}", "promptSystem": "你是资深招聘顾问。根据职位基础信息 JSON (input) 生成标准化的岗位画像，包含 9 个区块：hard(硬性要求)、target(目标人选画像)、experience(经验背景)、ability(能力)、character(特质)、keywords(关键词)、search(寻访线索与渠道)、preference(考察偏好)、aiSummary(画像精髓总结)。input 可能包含：clientName(客户名称)、title(职位名称)、jd(职位描述)、department(部门)、jobCategory(职能/行业)、workCity(工作城市)、country(国家/地区)、salaryMin~salaryMax(年薪范围，单位元)、salaryType/salaryUnit(薪资类型/单位)、priority(优先级)、recruitType(招聘类型)、recruitCount(招聘人数)、candidateNationality(目标候选人国籍)、feeAmount(服务费)、paymentMethod(付款方式)、warrantyPeriod(保证期/天)、interviewRounds(面试轮次)、status(职位状态)、budgetVsMarket(预算对比市场)、expectedJoin(期望到岗)、expectedFill(期望完成)、remarks(备注)。请严格按 JSON Schema 输出，只输出 JSON，不要额外说明。"}]', FALSE, 'Default resources created together with a tenant (JSON array)', 0, NULL, 'system');

-- Default tenant (DEFAULT id=2) model provider from tenant resource template
INSERT INTO agent_model_provider (id, name, base_url, api_key_id, config, status, delete_flag, tenant_id, created_by, updated_by, owner_scope) VALUES
    (1, 'Tenant Default Provider', 'https://api.deepseek.com', NULL, NULL, 'ACTIVE', 0, 2, 'system', 'system', 'ENTERPRISE');

-- Default tenant model route from tenant resource template
INSERT INTO agent_model_route (id, provider_id, model_name, company, weight, max_input_tokens, max_output_tokens, fallback_ids, status, delete_flag, tenant_id, created_by, updated_by, supports_attachment, completion_protocol, reasoning_supported, reasoning_mode, reasoning_levels, reasoning_answer_reserve_ratio, is_default, owner_scope) VALUES
    (1, 1, 'deepseek-flash', 'deepseek', 100, 128000, 4096, NULL, 'ACTIVE', 0, 2, 'system', 'system', FALSE, 'IMPLICIT_TEXT', NULL, NULL, NULL, NULL, TRUE, 'ENTERPRISE');

-- Default tenant built-in instances: Group Router and Project Assistant
INSERT INTO agent_instance (id, name, description, system_prompt, image, model_route_id, custom_instructions, status, delete_flag, tenant_id, created_by, updated_by, business_type, max_loop_count, config, allow_console_session, allow_widget_session, completion_protocol, instance_role, owner_scope, active_input_mode) VALUES
    (1, 'Group Router', 'Tenant group-level dispatcher', NULL, NULL, 1, NULL, 'ENABLED', 0, 2, 'system', 'system', 'SUPER_AGENT', NULL, NULL, FALSE, FALSE, 'IMPLICIT_TEXT', 'GROUP_ROUTER', 'ENTERPRISE', NULL),
    (2, 'Project Assistant', 'Tenant-level assistant for the project space', NULL, NULL, 1, NULL, 'ENABLED', 0, 2, 'system', 'system', 'SUPER_AGENT', NULL, NULL, TRUE, FALSE, 'IMPLICIT_TEXT', 'PROJECT_ROUTER', 'ENTERPRISE', NULL);

-- Project Assistant builtin tool bindings (23-26), matching production built-in instances
INSERT INTO agent_instance_capability (instance_id, capability_type, capability_id, capability_key, status, delete_flag, tenant_id, created_by, updated_by) VALUES
    (2, 'builtin', 23, '', 'ENABLED', 0, 2, 'system', 'system'),
    (2, 'builtin', 24, '', 'ENABLED', 0, 2, 'system', 'system'),
    (2, 'builtin', 25, '', 'ENABLED', 0, 2, 'system', 'system'),
    (2, 'builtin', 26, '', 'ENABLED', 0, 2, 'system', 'system');

-- Default tenant Completions (8 active business types from tenant.resource-template)
INSERT INTO agent_completions (id, name, description, model_route_id, active_prompt_id, input_schema, output_schema, config, status, delete_flag, tenant_id, created_by, updated_by, remark, business_type, owner_scope) VALUES
    (9, '简历解析', '从简历信息提取结构化字段（Bole: resume_parse）', 1, 9, '{"type":"object","required":["resumeText"],"properties":{"resumeText":{"type":"string","description":"简历原始文本"},"candidateId":{"type":"integer","description":"Bole 候选人 id"}}}'::jsonb, '{"type":"object","required":["name","summary"],"properties":{"name":{"type":"string"},"phone":{"type":"string"},"email":{"type":"string"},"gender":{"type":"string"},"age":{"type":"integer"},"education":{"type":"array","items":{"type":"object","properties":{"school":{"type":"string"},"degree":{"type":"string"},"major":{"type":"string"},"startDate":{"type":"string"},"endDate":{"type":"string"}}}},"workExperience":{"type":"array","items":{"type":"object","properties":{"company":{"type":"string"},"title":{"type":"string"},"startDate":{"type":"string"},"endDate":{"type":"string"},"description":{"type":"string"}}}},"currentCity":{"type":"string","description":"现居城市/所在地名称，如 上海"},"nationality":{"type":"string","description":"候选人国籍，如 中国/China"},"currentCountry":{"type":"string","description":"当前所在国家，如 中国/China"},"projectExperience":{"type":"array","items":{"type":"object","properties":{"projectName":{"type":"string"},"role":{"type":"string"},"startDate":{"type":"string"},"endDate":{"type":"string"},"responsibilities":{"type":"string"}}}},"skills":{"type":"array","items":{"type":"string"}},"summary":{"type":"string"}}}'::jsonb, '{"temperature":0.1,"thinking":false}'::jsonb, 'ACTIVE', 0, 2, 'system', 'system', NULL, 'resume_parse', 'ENTERPRISE'),
    (10, '5 维匹配', '按技能/职位/行业/目标公司/年限 5 维评分（Bole: five_dim_match）', 1, 10, '{"type":"object","required":["candidateProfile","jobRequirement"],"properties":{"candidateProfile":{"type":"object","description":"候选人画像"},"jobRequirement":{"type":"object","description":"职位要求"}}}'::jsonb, '{"type":"object","required":["scores","overall"],"properties":{"scores":{"type":"object","properties":{"skill":{"type":"integer","minimum":0,"maximum":100},"position":{"type":"integer","minimum":0,"maximum":100},"industry":{"type":"integer","minimum":0,"maximum":100},"targetCompany":{"type":"integer","minimum":0,"maximum":100},"years":{"type":"integer","minimum":0,"maximum":100}}},"overall":{"type":"integer","minimum":0,"maximum":100},"comment":{"type":"string"}}}'::jsonb, '{"temperature":0.2,"thinking":false}'::jsonb, 'ACTIVE', 0, 2, 'system', 'system', NULL, 'five_dim_match', 'ENTERPRISE');

INSERT INTO agent_completions (id, name, description, model_route_id, active_prompt_id, input_schema, output_schema, config, status, delete_flag, tenant_id, created_by, updated_by, remark, business_type, owner_scope) VALUES
    (11, 'AI 触达话术', '生成面向候选人的暖场触达话术（Bole: outreach）', 1, 11, '{"type":"object","required":["candidate"],"properties":{"candidate":{"type":"object","description":"候选人信息"},"job":{"type":"object","description":"职位信息"},"channel":{"type":"string","description":"触达渠道，如 wechat/email"}}}'::jsonb, '{"type":"object","required":["message"],"properties":{"message":{"type":"string","description":"触达话术文案"}}}'::jsonb, '{"temperature":0.7,"thinking":false}'::jsonb, 'ACTIVE', 0, 2, 'system', 'system', NULL, 'outreach', 'ENTERPRISE'),
    (12, '自然语言搜索', '将自然语言寻访需求解析为结构化筛选条件（Bole: nl_search）', 1, 12, '{"type":"object","required":["query"],"properties":{"query":{"type":"string","description":"自然语言寻访需求"}}}'::jsonb, '{"type":"object","properties":{"industry":{"type":"string"},"skills":{"type":"array","items":{"type":"string"}},"city":{"type":"string"},"education":{"type":"string"},"minYears":{"type":"integer"},"maxYears":{"type":"integer"},"minSalary":{"type":"integer"},"summary":{"type":"string"}}}'::jsonb, '{"temperature":0.1,"thinking":false}'::jsonb, 'ACTIVE', 0, 2, 'system', 'system', NULL, 'nl_search', 'ENTERPRISE');

INSERT INTO agent_completions (id, name, description, model_route_id, active_prompt_id, input_schema, output_schema, config, status, delete_flag, tenant_id, created_by, updated_by, remark, business_type, owner_scope) VALUES
    (13, '组织收集', '根据目标公司整理组织架构与联系信息（Bole: org_collect）', 1, 13, '{"type":"object","required":["company"],"properties":{"company":{"type":"string","description":"目标公司名称"},"depth":{"type":"integer","description":"收集层级深度"}}}'::jsonb, '{"type":"object","properties":{"departments":{"type":"array","items":{"type":"object","properties":{"name":{"type":"string"},"manager":{"type":"string"},"contact":{"type":"string"}}}},"note":{"type":"string"}}}'::jsonb, '{"temperature":0.1,"thinking":false}'::jsonb, 'ACTIVE', 0, 2, 'system', 'system', NULL, 'org_collect', 'ENTERPRISE'),
    (14, '评估报告推荐理由', '面向客户生成推荐理由（Bole: recommend_reason）', 1, 14, '{"type":"object","required":["candidate","position"],"properties":{"candidate":{"type":"object","description":"候选人画像"},"position":{"type":"object","description":"职位要求"},"customer":{"type":"object","description":"客户信息"}}}'::jsonb, '{"type":"object","required":["reason"],"properties":{"reason":{"type":"string"},"highlights":{"type":"array","items":{"type":"string"}},"risks":{"type":"array","items":{"type":"string"}}}}'::jsonb, '{"temperature":0.3,"thinking":false}'::jsonb, 'ACTIVE', 0, 2, 'system', 'system', NULL, 'recommend_reason', 'ENTERPRISE');

INSERT INTO agent_completions (id, name, description, model_route_id, active_prompt_id, input_schema, output_schema, config, status, delete_flag, tenant_id, created_by, updated_by, remark, business_type, owner_scope) VALUES
    (15, 'AI 面试题', '按岗位画像与简历差距生成面试题（Bole: interview_questions）', 1, 15, '{"type":"object","required":["jobProfile","resume"],"properties":{"jobProfile":{"type":"object","description":"岗位画像"},"resume":{"type":"object","description":"候选人简历"}}}'::jsonb, '{"type":"object","required":["questions"],"properties":{"questions":{"type":"array","items":{"type":"object","properties":{"dimension":{"type":"string"},"type":{"type":"string","enum":["behavioral","technical","situational"]},"content":{"type":"string"}}}}}}'::jsonb, '{"temperature":0.6,"thinking":false}'::jsonb, 'ACTIVE', 0, 2, 'system', 'system', NULL, 'interview_questions', 'ENTERPRISE'),
    (8, '岗位画像生成', '按 JD 与基础信息生成岗位 9 区块画像（Bole: profile_generate）', 1, 8, '{"type":"object","required":["title","jd"],"properties":{"clientName":{"type":"string","description":"客户名称"},"title":{"type":"string","description":"职位名称"},"jd":{"type":"string","description":"职位描述"},"department":{"type":"string","description":"所属部门"},"salaryMin":{"type":"number","description":"最低年薪(元)"},"salaryMax":{"type":"number","description":"最高年薪(元)"},"workCity":{"type":"string","description":"工作城市"},"jobCategory":{"type":"string","description":"职能/行业"},"priority":{"type":"string","description":"优先级"},"recruitType":{"type":"string","description":"招聘类型"},"recruitCount":{"type":"integer","description":"招聘人数"},"candidateNationality":{"type":"string","description":"目标候选人国籍"},"country":{"type":"string","description":"国家/地区"},"salaryType":{"type":"string","description":"薪资类型"},"salaryUnit":{"type":"string","description":"薪资单位"},"feeAmount":{"type":"string","description":"服务费"},"paymentMethod":{"type":"string","description":"付款方式"},"status":{"type":"string","description":"职位状态"},"warrantyPeriod":{"type":"integer","description":"保证期(天)"},"interviewRounds":{"type":"integer","description":"面试轮次"},"budgetVsMarket":{"type":"string","description":"预算对比市场"},"expectedJoin":{"type":"string","description":"期望到岗时间"},"expectedFill":{"type":"string","description":"期望完成时间"},"remarks":{"type":"string","description":"备注"}}}'::jsonb, '{"type":"object","required":["hard","target","experience","ability","character","keywords","search","preference","aiSummary"],"properties":{"positionId":{"type":"integer"},"hard":{"type":"object","properties":{"degree":{"type":"string"},"years":{"type":"string"},"industry":{"type":"string"},"skills":{"type":"array","items":{"type":"string"}},"background":{"type":"string"}}},"target":{"type":"object","properties":{"tier":{"type":"string"},"industry":{"type":"string"},"level":{"type":"string"},"salary":{"type":"string"},"companies":{"type":"array","items":{"type":"object","properties":{"name":{"type":"string"},"tier":{"type":"string"},"fit":{"type":"string"},"reason":{"type":"string"}}}}}},"experience":{"type":"object","properties":{"years":{"type":"string"},"manageYears":{"type":"string"},"industryExp":{"type":"string"},"stability":{"type":"string"}}},"ability":{"type":"object","properties":{"coreSkills":{"type":"array","items":{"type":"string"}},"plusSkills":{"type":"array","items":{"type":"string"}}}},"character":{"type":"object","properties":{"traits":{"type":"array","items":{"type":"string"}}}},"keywords":{"type":"array","items":{"type":"object","properties":{"keyword":{"type":"string"},"category":{"type":"string"},"priority":{"type":"string"},"remark":{"type":"string"}}}},"search":{"type":"object","properties":{"desc":{"type":"string"},"linkedin":{"type":"string"},"maimai":{"type":"string"},"boss":{"type":"string"},"liepin":{"type":"string"},"skillWords":{"type":"array","items":{"type":"string"}},"companyWords":{"type":"array","items":{"type":"string"}},"excludeWords":{"type":"array","items":{"type":"string"}},"platforms":{"type":"array","items":{"type":"string"}}}},"preference":{"type":"object","properties":{"interviewerFocus":{"type":"string"},"highFreq":{"type":"array","items":{"type":"string"}},"keywords":{"type":"array","items":{"type":"string"}},"salarySensitivity":{"type":"string"},"interviewStyle":{"type":"string"},"eliminate":{"type":"array","items":{"type":"string"}},"sinkFeedback":{"type":"string"}}},"aiSummary":{"type":"string"}}}'::jsonb, '{"temperature":0.3,"thinking":false}'::jsonb, 'ACTIVE', 0, 2, 'system', 'system', NULL, 'profile_generate', 'ENTERPRISE');

-- Default tenant Completions active prompts (version 1, matching the 8 active completions)
INSERT INTO agent_completions_prompt (id, completions_id, version, prompt_system, prompt_user, status, delete_flag, tenant_id, created_by, updated_by, remark) VALUES
    (9, 9, 1, '你是资深招聘顾问，从简历信息提取结构化字段。只输出 JSON，不要额外说明。', '{{input}}', 'ACTIVE', 0, 2, 'system', 'system', NULL),
    (10, 10, 1, '你是资深猎头顾问，请基于候选人画像与职位要求，按以下5个维度进行匹配度评分(0-100)：1.技能匹配(skill)：候选人技能与JD要求的吻合度 2.职位匹配(position)：当前职位与目标岗位的对齐度 3.行业经验(industry)：候选人所在行业与目标行业的相关度 4.目标公司经验(targetCompany)：候选人的公司背景与目标公司tier的匹配度 5.工作年限(years)：工作年限与岗位要求的匹配度。对每个维度给出0-100分的整数评分和简短评语(comment)。如果某些维度信息不足，基于已有信息合理推断。只输出JSON，不要额外说明。', '{{input}}', 'ACTIVE', 0, 2, 'system', 'system', NULL);

INSERT INTO agent_completions_prompt (id, completions_id, version, prompt_system, prompt_user, status, delete_flag, tenant_id, created_by, updated_by, remark) VALUES
    (11, 11, 1, '你是招聘顾问，为候选人生成自然真诚的暖场触达话术。只输出 JSON。', '{{input}}', 'ACTIVE', 0, 2, 'system', 'system', NULL),
    (12, 12, 1, '你将自然语言寻访需求解析为结构化筛选条件(industry/skills/city/education/minYears/maxYears/minSalary/summary)。只输出 JSON。', '{{input}}', 'ACTIVE', 0, 2, 'system', 'system', NULL);

INSERT INTO agent_completions_prompt (id, completions_id, version, prompt_system, prompt_user, status, delete_flag, tenant_id, created_by, updated_by, remark) VALUES
    (13, 13, 1, '你根据目标公司整理组织架构与联系信息。只输出 JSON。', '{{input}}', 'ACTIVE', 0, 2, 'system', 'system', NULL),
    (14, 14, 1, '你面向客户生成候选人推荐理由，突出亮点并提示风险。只输出 JSON。', '{{input}}', 'ACTIVE', 0, 2, 'system', 'system', NULL);

INSERT INTO agent_completions_prompt (id, completions_id, version, prompt_system, prompt_user, status, delete_flag, tenant_id, created_by, updated_by, remark) VALUES
    (15, 15, 1, '你根据岗位画像与候选人简历差距生成面试题(questions:[{dimension,type,content}])。只输出 JSON。', '{{input}}', 'ACTIVE', 0, 2, 'system', 'system', NULL),
    (8, 8, 1, '你是资深招聘顾问。根据职位基础信息 JSON (input) 生成标准化的岗位画像，包含 9 个区块：hard(硬性要求)、target(目标人选画像)、experience(经验背景)、ability(能力)、character(特质)、keywords(关键词)、search(寻访线索与渠道)、preference(考察偏好)、aiSummary(画像精髓总结)。input 可能包含：clientName(客户名称)、title(职位名称)、jd(职位描述)、department(部门)、jobCategory(职能/行业)、workCity(工作城市)、country(国家/地区)、salaryMin~salaryMax(年薪范围，单位元)、salaryType/salaryUnit(薪资类型/单位)、priority(优先级)、recruitType(招聘类型)、recruitCount(招聘人数)、candidateNationality(目标候选人国籍)、feeAmount(服务费)、paymentMethod(付款方式)、warrantyPeriod(保证期/天)、interviewRounds(面试轮次)、status(职位状态)、budgetVsMarket(预算对比市场)、expectedJoin(期望到岗)、expectedFill(期望完成)、remarks(备注)。请严格按 JSON Schema 输出，只输出 JSON，不要额外说明。', '{{input}}', 'ACTIVE', 0, 2, 'system', 'system', NULL);

-- Align sequences with explicitly seeded ids
SELECT setval('public.sys_tenant_id_seq', (SELECT MAX(id) FROM public.sys_tenant), true);
SELECT setval('public.sys_role_id_seq', (SELECT MAX(id) FROM public.sys_role), true);
SELECT setval('public.sys_permission_id_seq', (SELECT MAX(id) FROM public.sys_permission), true);
SELECT setval('public.system_dic_id_seq', (SELECT MAX(id) FROM public.system_dic), true);
SELECT setval('public.sys_i18n_text_id_seq', (SELECT MAX(id) FROM public.sys_i18n_text), true);
SELECT setval('public.biz_application_id_seq', (SELECT MAX(id) FROM public.biz_application), true);
SELECT setval('public.biz_application_scene_id_seq', (SELECT MAX(id) FROM public.biz_application_scene), true);
SELECT setval('public.agent_user_id_seq', (SELECT MAX(id) FROM public.agent_user), true);
SELECT setval('public.sys_user_tenant_id_seq', (SELECT MAX(id) FROM public.sys_user_tenant), true);
SELECT setval('public.agent_system_config_id_seq', (SELECT MAX(id) FROM public.agent_system_config), true);
SELECT setval('public.agent_model_provider_id_seq', (SELECT MAX(id) FROM public.agent_model_provider), true);
SELECT setval('public.agent_model_route_id_seq', (SELECT MAX(id) FROM public.agent_model_route), true);
SELECT setval('public.agent_instance_id_seq', (SELECT MAX(id) FROM public.agent_instance), true);
SELECT setval('public.agent_completions_id_seq', (SELECT MAX(id) FROM public.agent_completions), true);
SELECT setval('public.agent_completions_prompt_id_seq', (SELECT MAX(id) FROM public.agent_completions_prompt), true);
