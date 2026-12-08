unit UnitEntregador.Model;

interface

uses
  {$IFDEF PORTALORM}
  UnitPortalORM.Model;
  {$ELSE}
  UnitBancoDeDados.Model;
  {$ENDIF}

type
	[TRecursoServidor('/entregador')]
	[TNomeTabela('ENTREGADOR', 'ENT_CODIGO')]
	TEntregador = class(TTabela)
	private
		FCodigo: integer;
    FNome: string;
    FTelefone: string;
	public
		[TCampo('ENT_CODIGO', 'INTEGER NOT NULL PRIMARY KEY')]
		property Codigo: integer read FCodigo write FCodigo;
    [TCampo('ENT_NOME', 'VARCHAR(200)')]
    property Nome: string read FNome write FNome;
    [TCampo('ENT_TELEFONE', 'VARCHAR(30)')]
    property Telefone: string read FTelefone write FTelefone;
	end;

implementation

end.
