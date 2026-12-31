"use client";

import { BriefcaseIcon, CodeIcon, FileTextIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupAction, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuAction, SidebarMenuButton, SidebarMenuItem, SidebarRail, useSidebar } from "@/components/ui/sidebar";
import type { Conversation } from "@/lib/conversation";

export function AppSidebar({ list, active, busy, onNew, onOpen, onRemove, onExample }: { list: Conversation[]; active: string | null; busy: Set<string>; onNew: () => void; onOpen: (id: string) => void; onRemove: (id: string) => void; onExample: () => void }) {
  const { setOpenMobile, isMobile, state } = useSidebar();
  const then = (f: () => void) => () => { f(); setOpenMobile(false); };
  return (
    <Sidebar>
      <nav aria-label="대화와 관련 링크" inert={!isMobile && state === "collapsed"} className="flex min-h-0 flex-1 flex-col">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" className="text-xl font-semibold" onClick={then(onNew)}>A11y Agent</SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>대화 기록</SidebarGroupLabel>
          <SidebarGroupAction title="새 대화" onClick={then(onNew)}><PlusIcon /><span className="sr-only">새 대화</span></SidebarGroupAction>
          <SidebarGroupContent>
            <SidebarMenu>
              {list.map((c) => (
                <SidebarMenuItem key={c.id}>
                  <SidebarMenuButton isActive={c.id === active} aria-current={c.id === active || undefined} onClick={then(() => onOpen(c.id))}>
                    {busy.has(c.id) && <Spinner aria-label="진행 중" />}<span className="truncate">{c.title}</span>
                  </SidebarMenuButton>
                  <SidebarMenuAction showOnHover onClick={() => onRemove(c.id)}><Trash2Icon /><span className="sr-only">{c.title} 삭제</span></SidebarMenuAction>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
            {!list.length && <p className="px-2 py-1.5 text-xs text-muted-foreground">아직 대화가 없습니다. 대화는 이 브라우저에만 남습니다.</p>}
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>예시</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem><SidebarMenuButton onClick={then(onExample)}><FileTextIcon /><span>저장된 진단 결과</span></SidebarMenuButton></SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem><SidebarMenuButton asChild><a href="https://winun1127.github.io"><BriefcaseIcon /><span>포트폴리오</span></a></SidebarMenuButton></SidebarMenuItem>
          <SidebarMenuItem><SidebarMenuButton asChild><a href="https://github.com/winun1127/a11y-agent"><CodeIcon /><span>코드</span></a></SidebarMenuButton></SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      </nav>
      <SidebarRail aria-label="사이드바 여닫기" title="사이드바 여닫기" />
    </Sidebar>
  );
}
